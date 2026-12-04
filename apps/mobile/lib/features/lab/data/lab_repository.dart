import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../core/api/api_client.dart';
import '../../../../core/auth/auth_provider.dart';
import 'lab_models.dart';

const _kCachedOrders = 'mcms_mobile_lab_cache_orders_v1';
const _kCachedPatients = 'mcms_mobile_lab_cache_patients_v1';
const _kLocalInventory = 'mcms_mobile_lab_inventory_v1';
const _kLocalQc = 'mcms_mobile_lab_qc_v1';

String formatLabDateTime(String? iso) {
  if (iso == null || iso.isEmpty) return '—';
  final dt = DateTime.tryParse(iso);
  if (dt == null) return iso;
  final local = dt.toLocal();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  final hour = local.hour % 12 == 0 ? 12 : local.hour % 12;
  final min = local.minute.toString().padLeft(2, '0');
  final ampm = local.hour >= 12 ? 'PM' : 'AM';
  return '${months[local.month - 1]} ${local.day}, $hour:$min $ampm';
}

String formatGenderLabel(String? g) {
  if (g == null || g.trim().isEmpty) return 'Not recorded';
  final u = g.trim().toUpperCase();
  if (u == 'M' || u == 'MALE') return 'Male';
  if (u == 'F' || u == 'FEMALE') return 'Female';
  if (u == 'O' || u == 'OTHER') return 'Other';
  return g;
}

// ─── Lab State ────────────────────────────────────────────────────────────────

class LabState {
  final List<LabTestOrder> orders;
  final List<LabPatientRecord> patients;
  final bool isLoading;
  final bool isSubmitting;
  final bool isUsingCachedData;
  final String? error;
  final DateTime? lastSyncedAt;

  const LabState({
    this.orders = const [],
    this.patients = const [],
    this.isLoading = false,
    this.isSubmitting = false,
    this.isUsingCachedData = false,
    this.error,
    this.lastSyncedAt,
  });

  LabState copyWith({
    List<LabTestOrder>? orders,
    List<LabPatientRecord>? patients,
    bool? isLoading,
    bool? isSubmitting,
    bool? isUsingCachedData,
    String? error,
    bool clearError = false,
    DateTime? lastSyncedAt,
  }) {
    return LabState(
      orders: orders ?? this.orders,
      patients: patients ?? this.patients,
      isLoading: isLoading ?? this.isLoading,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      isUsingCachedData: isUsingCachedData ?? this.isUsingCachedData,
      error: clearError ? null : (error ?? this.error),
      lastSyncedAt: lastSyncedAt ?? this.lastSyncedAt,
    );
  }

  List<LabOrderSampleItem> get samples {
    final list = <LabOrderSampleItem>[];
    for (final o in orders) {
      if (o.samples.isNotEmpty) {
        list.addAll(o.samples);
      } else {
        list.add(LabOrderSampleItem(
          id: o.id,
          orderId: o.id,
          orderNumber: o.orderNumber,
          sampleId: o.orderNumber,
          sampleType: o.requestedTests.isNotEmpty
              ? o.requestedTests.first.sampleType
              : 'Blood',
          patientId: o.patientId,
          patientName: o.patientName,
          patientPid: o.patientPid,
          testName: o.primaryTestName,
          department: o.department,
          status: o.status == LabOrderStatus.cancelled
              ? LabSampleStatus.rejected
              : LabSampleStatus.pendingCollection,
          priority: o.priority,
        ));
      }
    }
    return list;
  }

  List<LabOrderResultItem> get results {
    return orders.expand((o) => o.results).toList();
  }

  List<LabPanicAlert> get abnormalAlerts {
    final alerts = <LabPanicAlert>[];
    for (final o in orders) {
      if (o.status == LabOrderStatus.cancelled) continue;
      for (final r in o.results) {
        if (r.isAbnormal) {
          alerts.add(LabPanicAlert(
            id: r.id,
            orderId: o.id,
            orderNumber: o.orderNumber,
            title: 'Abnormal ${r.testName}',
            parameter: r.testName,
            value: '${r.value}${r.unit.isNotEmpty ? ' ${r.unit}' : ''}',
            referenceRange:
                r.referenceRange.isNotEmpty ? r.referenceRange : 'See reference',
            patientName: o.patientName,
            patientPid: o.patientPid,
            doctorName: o.orderingDoctor,
            timestamp: formatLabDateTime(r.performedAt),
            isVerified: r.isVerified,
          ));
        }
      }
    }
    return alerts;
  }

  LabKpis get kpis {
    final active =
        orders.where((o) => o.status != LabOrderStatus.cancelled).toList();
    return LabKpis(
      totalOrders: active.length,
      pendingDraw: active.where((o) => o.status == LabOrderStatus.pending).length,
      collectedWaitingBench:
          active.where((o) => o.status == LabOrderStatus.collected).length,
      inLabCount: active.where((o) => o.status == LabOrderStatus.inLab).length,
      awaitingVerification:
          active.where((o) => o.status == LabOrderStatus.resulted).length,
      verifiedResults:
          active.where((o) => o.status == LabOrderStatus.verified).length,
      abnormalCount: active.where((o) => o.hasAbnormal).length,
      statCount: active
          .where((o) =>
              (o.priority == LabPriority.stat ||
                  o.priority == LabPriority.urgent) &&
              o.status != LabOrderStatus.verified)
          .length,
    );
  }
}

// ─── Lab State Notifier ───────────────────────────────────────────────────────

class LabNotifier extends StateNotifier<LabState> {
  final MobileApiClient _apiClient;

  LabNotifier(this._apiClient) : super(const LabState()) {
    _hydrateFromCache();
  }

  Future<void> _hydrateFromCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final ordersRaw = prefs.getString(_kCachedOrders);
      final patientsRaw = prefs.getString(_kCachedPatients);

      List<LabTestOrder> cachedOrders = [];
      List<LabPatientRecord> cachedPatients = [];
      if (ordersRaw != null && ordersRaw.isNotEmpty) {
        final decoded = jsonDecode(ordersRaw) as List<dynamic>;
        cachedOrders = decoded
            .whereType<Map<String, dynamic>>()
            .map(LabTestOrder.fromDto)
            .toList();
      }
      if (patientsRaw != null && patientsRaw.isNotEmpty) {
        final decoded = jsonDecode(patientsRaw) as List<dynamic>;
        cachedPatients = decoded
            .whereType<Map<String, dynamic>>()
            .map(LabPatientRecord.fromDto)
            .toList();
      }
      if (cachedOrders.isNotEmpty || cachedPatients.isNotEmpty) {
        state = state.copyWith(
          orders: cachedOrders,
          patients: cachedPatients,
          isUsingCachedData: true,
        );
      }
    } catch (e) {
      debugPrint('[LabRepo] Cache hydrate failed: $e');
    }
  }

  Future<void> loadFromApi() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final results = await Future.wait<dynamic>([
        _apiClient.getLabOrders(),
        _apiClient.getPatients(limit: 100),
      ]);

      final rawOrders = results[0] as List<dynamic>;
      final patMap = results[1] as Map<String, dynamic>;
      final rawPatients = (patMap['data'] as List<dynamic>?) ?? [];

      final parsedOrders = rawOrders
          .whereType<Map<String, dynamic>>()
          .map(LabTestOrder.fromDto)
          .toList();
      final parsedPatients = rawPatients
          .whereType<Map<String, dynamic>>()
          .map(LabPatientRecord.fromDto)
          .toList();

      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_kCachedOrders, jsonEncode(rawOrders));
        await prefs.setString(_kCachedPatients, jsonEncode(rawPatients));
      } catch (_) {}

      state = state.copyWith(
        orders: parsedOrders,
        patients: parsedPatients,
        isLoading: false,
        isUsingCachedData: false,
        clearError: true,
        lastSyncedAt: DateTime.now(),
      );
    } catch (e) {
      final msg = e.toString().replaceFirst('Exception: ', '');
      state = state.copyWith(
        isLoading: false,
        isUsingCachedData: state.orders.isNotEmpty,
        error: msg,
      );
    }
  }

  void _replaceOrderFromDto(Map<String, dynamic> dto) {
    final updated = LabTestOrder.fromDto(dto);
    final list = [...state.orders];
    final idx = list.indexWhere((o) => o.id == updated.id);
    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.insert(0, updated);
    }
    state = state.copyWith(orders: list, lastSyncedAt: DateTime.now());
  }

  Future<LabTestOrder> collectSample(
    String orderId,
    String sampleId, {
    required String sampleType,
    required String sampleBarcode,
    String? tubeType,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.collectLabSample(orderId, sampleId, {
        'sampleId': sampleBarcode.trim(),
        'sampleType': sampleType.trim(),
        if (tubeType != null && tubeType.trim().isNotEmpty)
          'tubeType': tubeType.trim(),
      });
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> receiveSample(
    String orderId,
    String sampleId, {
    String? notes,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.receiveLabSample(
        orderId,
        sampleId,
        notes != null && notes.trim().isNotEmpty
            ? {'notes': notes.trim()}
            : const <String, dynamic>{},
      );
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> recordResult(
    String orderId, {
    required String testName,
    String? testCategory,
    required String value,
    String? unit,
    String? referenceRange,
    required bool isAbnormal,
    String? notes,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.recordLabResult(orderId, {
        'testName': testName.trim(),
        if (testCategory != null && testCategory.trim().isNotEmpty)
          'testCategory': testCategory.trim(),
        'value': value.trim(),
        if (unit != null && unit.trim().isNotEmpty) 'unit': unit.trim(),
        if (referenceRange != null && referenceRange.trim().isNotEmpty)
          'referenceRange': referenceRange.trim(),
        'isAbnormal': isAbnormal,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      });
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> updateResult(
    String orderId,
    String resultId, {
    required String testName,
    String? testCategory,
    required String value,
    String? unit,
    String? referenceRange,
    required bool isAbnormal,
    String? notes,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.updateLabResult(orderId, resultId, {
        'testName': testName.trim(),
        if (testCategory != null && testCategory.trim().isNotEmpty)
          'testCategory': testCategory.trim(),
        'value': value.trim(),
        if (unit != null && unit.trim().isNotEmpty) 'unit': unit.trim(),
        if (referenceRange != null && referenceRange.trim().isNotEmpty)
          'referenceRange': referenceRange.trim(),
        'isAbnormal': isAbnormal,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      });
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> verifyResult(String orderId, String resultId) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.verifyLabResult(orderId, resultId);
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> verifyAllResults(String orderId) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.verifyAllLabResults(orderId);
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> updateOrderStatusOrNotes(
    String orderId, {
    String? status,
    String? clinicalNotes,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.updateLabOrder(orderId, {
        if (status != null) 'status': status,
        if (clinicalNotes != null) 'clinicalNotes': clinicalNotes,
      });
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }

  Future<LabTestOrder> createOrder({
    required String patientId,
    required String testName,
    required String testCategory,
    required String sampleType,
    String priority = 'ROUTINE',
    String? clinicalNotes,
  }) async {
    if (state.isSubmitting) {
      throw Exception('Another laboratory action is already in progress.');
    }
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final dto = await _apiClient.createLabOrder({
        'patientId': patientId,
        'priority': priority,
        if (clinicalNotes != null && clinicalNotes.trim().isNotEmpty)
          'clinicalNotes': clinicalNotes.trim(),
        'tests': [
          {
            'testName': testName.trim(),
            'testCategory': testCategory.trim(),
            'sampleType': sampleType.trim(),
          }
        ],
      });
      _replaceOrderFromDto(dto);
      return LabTestOrder.fromDto(dto);
    } finally {
      state = state.copyWith(isSubmitting: false);
    }
  }
}

final labProvider = StateNotifierProvider<LabNotifier, LabState>((ref) {
  final client = ref.watch(apiClientProvider);
  return LabNotifier(client);
});

final labProfileProvider = Provider<LabTechProfile>((ref) {
  final auth = ref.watch(authProvider);
  final labState = ref.watch(labProvider);
  final user = auth.user;
  final alerts = labState.abnormalAlerts.length +
      labState.orders
          .where((o) =>
              o.status == LabOrderStatus.resulted ||
              (o.priority == LabPriority.stat &&
                  o.status != LabOrderStatus.verified &&
                  o.status != LabOrderStatus.cancelled))
          .length;

  return LabTechProfile(
    name: (user?.displayName.isNotEmpty == true)
        ? user!.displayName
        : 'Lab Technician',
    role: user?.jobTitle ?? user?.role ?? 'LAB_TECHNICIAN',
    department: user?.department ?? 'Clinical Laboratory',
    email: user?.email ?? '',
    phone: user?.phoneNumber ?? '—',
    hospital: user?.tenantName ?? 'MCMS Clinic',
    employeeId: user?.employeeNumber ?? '—',
    shift: 'Active Shift',
    unreadNotifications: alerts,
    pendingSync: 0,
  );
});

bool userCanCreateLabOrder(AuthUser? user) {
  if (user == null) return false;
  if (user.permissions.contains('lab:orders:create')) return true;
  final role = user.role.toUpperCase();
  return role == 'DOCTOR' || role == 'CLINIC_ADMIN' || role == 'SUPER_ADMIN';
}

// ─── Local Bench Inventory & QC Notifiers (SharedPreferences, No Mock Data) ───

class LabInventoryNotifier extends StateNotifier<List<LabInventoryItem>> {
  LabInventoryNotifier() : super(const []) {
    _load();
  }

  Future<void> _load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kLocalInventory);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as List<dynamic>;
        state = decoded
            .whereType<Map<String, dynamic>>()
            .map(LabInventoryItem.fromJson)
            .toList();
      }
    } catch (_) {}
  }

  Future<void> _persist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _kLocalInventory,
        jsonEncode(state.map((e) => e.toJson()).toList()),
      );
    } catch (_) {}
  }

  Future<void> addItem(LabInventoryItem item) async {
    state = [item, ...state];
    await _persist();
  }

  Future<void> adjustStock(String id, int delta) async {
    state = [
      for (final item in state)
        if (item.id == id)
          LabInventoryItem(
            id: item.id,
            name: item.name,
            category: item.category,
            lotNumber: item.lotNumber,
            currentStock: (item.currentStock + delta).clamp(0, 99999),
            minimumThreshold: item.minimumThreshold,
            unit: item.unit,
            expiryDate: item.expiryDate,
          )
        else
          item
    ];
    await _persist();
  }

  Future<void> removeItem(String id) async {
    state = state.where((i) => i.id != id).toList();
    await _persist();
  }
}

final labInventoryProvider =
    StateNotifierProvider<LabInventoryNotifier, List<LabInventoryItem>>((ref) {
  return LabInventoryNotifier();
});

class LabQcNotifier extends StateNotifier<List<LabAnalyzerQcItem>> {
  LabQcNotifier() : super(const []) {
    _load();
  }

  Future<void> _load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kLocalQc);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as List<dynamic>;
        state = decoded
            .whereType<Map<String, dynamic>>()
            .map(LabAnalyzerQcItem.fromJson)
            .toList();
      }
    } catch (_) {}
  }

  Future<void> _persist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _kLocalQc,
        jsonEncode(state.map((e) => e.toJson()).toList()),
      );
    } catch (_) {}
  }

  Future<void> addLog(LabAnalyzerQcItem item) async {
    state = [item, ...state];
    await _persist();
  }

  Future<void> removeLog(String id) async {
    state = state.where((q) => q.id != id).toList();
    await _persist();
  }
}

final labQcProvider =
    StateNotifierProvider<LabQcNotifier, List<LabAnalyzerQcItem>>((ref) {
  return LabQcNotifier();
});

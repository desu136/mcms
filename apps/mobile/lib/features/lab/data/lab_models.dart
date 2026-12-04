// ─── Lab Technician Live Domain Models ───────────────────────────────────────

class LabTechProfile {
  final String name;
  final String role;
  final String department;
  final String email;
  final String phone;
  final String hospital;
  final String employeeId;
  final String shift;
  final int unreadNotifications;
  final int pendingSync;

  const LabTechProfile({
    required this.name,
    required this.role,
    required this.department,
    required this.email,
    required this.phone,
    required this.hospital,
    required this.employeeId,
    required this.shift,
    this.unreadNotifications = 0,
    this.pendingSync = 0,
  });
}

// ─── Lab KPIs ─────────────────────────────────────────────────────────────────

class LabKpis {
  final int totalOrders;
  final int pendingDraw;
  final int collectedWaitingBench;
  final int inLabCount;
  final int awaitingVerification;
  final int verifiedResults;
  final int abnormalCount;
  final int statCount;

  const LabKpis({
    this.totalOrders = 0,
    this.pendingDraw = 0,
    this.collectedWaitingBench = 0,
    this.inLabCount = 0,
    this.awaitingVerification = 0,
    this.verifiedResults = 0,
    this.abnormalCount = 0,
    this.statCount = 0,
  });
}

// ─── Priority & Status Enums ──────────────────────────────────────────────────

enum LabPriority { stat, urgent, routine }

enum LabOrderStatus {
  pending,
  collected,
  inLab,
  resulted,
  verified,
  cancelled,
}

enum LabSampleStatus {
  pendingCollection,
  collected,
  receivedInLab,
  processed,
  rejected,
}

// ─── Requested Test DTO ───────────────────────────────────────────────────────

class LabRequestedTest {
  final String testName;
  final String testCategory;
  final String sampleType;

  const LabRequestedTest({
    required this.testName,
    required this.testCategory,
    required this.sampleType,
  });

  factory LabRequestedTest.fromDto(Map<String, dynamic> json) {
    return LabRequestedTest(
      testName: (json['testName'] as String?) ?? 'Lab Test',
      testCategory: (json['testCategory'] as String?) ?? 'General Lab',
      sampleType: (json['sampleType'] as String?) ?? 'Blood',
    );
  }
}

// ─── Sample / Specimen DTO ────────────────────────────────────────────────────

class LabOrderSampleItem {
  final String id;
  final String orderId;
  final String orderNumber;
  final String sampleId;
  final String sampleType;
  final String? tubeType;
  final String patientId;
  final String patientName;
  final String patientPid;
  final String testName;
  final String department;
  final LabSampleStatus status;
  final String? collectedByName;
  final String? collectedAt;
  final String? receivedByName;
  final String? receivedAt;
  final LabPriority priority;

  const LabOrderSampleItem({
    required this.id,
    required this.orderId,
    required this.orderNumber,
    required this.sampleId,
    required this.sampleType,
    this.tubeType,
    required this.patientId,
    required this.patientName,
    required this.patientPid,
    required this.testName,
    required this.department,
    required this.status,
    this.collectedByName,
    this.collectedAt,
    this.receivedByName,
    this.receivedAt,
    this.priority = LabPriority.routine,
  });

  factory LabOrderSampleItem.fromDto(
    Map<String, dynamic> json, {
    required String orderId,
    required String orderNumber,
    required String orderStatus,
    required String patientId,
    required String patientName,
    required String patientPid,
    required String primaryTestName,
    required String department,
    required LabPriority priority,
  }) {
    final rawStatus = (json['status'] as String? ?? 'PENDING').toUpperCase();
    final ordUpper = orderStatus.toUpperCase();
    final LabSampleStatus mappedStatus;
    if (ordUpper == 'CANCELLED' || rawStatus == 'REJECTED') {
      mappedStatus = LabSampleStatus.rejected;
    } else if (ordUpper == 'VERIFIED' ||
        ordUpper == 'COMPLETED' ||
        ordUpper == 'RESULTED') {
      mappedStatus = LabSampleStatus.processed;
    } else if (rawStatus == 'IN_LAB' ||
        ordUpper == 'IN_LAB' ||
        ordUpper == 'IN_PROGRESS' ||
        ordUpper == 'PROCESSING') {
      mappedStatus = LabSampleStatus.receivedInLab;
    } else if (rawStatus == 'COLLECTED' || ordUpper == 'COLLECTED') {
      mappedStatus = LabSampleStatus.collected;
    } else {
      mappedStatus = LabSampleStatus.pendingCollection;
    }

    return LabOrderSampleItem(
      id: (json['id'] as String?) ?? '',
      orderId: orderId,
      orderNumber: orderNumber,
      sampleId: (json['sampleId'] as String?) ?? orderNumber,
      sampleType: (json['sampleType'] as String?) ?? 'Blood',
      tubeType: json['tubeType'] as String?,
      patientId: patientId,
      patientName: patientName,
      patientPid: patientPid,
      testName: primaryTestName,
      department: department,
      status: mappedStatus,
      collectedByName: json['collectedByName'] as String?,
      collectedAt: json['collectedAt'] as String?,
      receivedByName: json['receivedByName'] as String?,
      receivedAt: json['receivedAt'] as String?,
      priority: priority,
    );
  }
}

// ─── Lab Result DTO ───────────────────────────────────────────────────────────

class LabOrderResultItem {
  final String id;
  final String orderId;
  final String orderNumber;
  final String patientId;
  final String patientName;
  final String patientPid;
  final String testName;
  final String testCategory;
  final String value;
  final String unit;
  final String referenceRange;
  final bool isAbnormal;
  final String? notes;
  final String? performedByName;
  final String performedAt;
  final String? verifiedByName;
  final String? verifiedAt;

  const LabOrderResultItem({
    required this.id,
    required this.orderId,
    required this.orderNumber,
    required this.patientId,
    required this.patientName,
    required this.patientPid,
    required this.testName,
    required this.testCategory,
    required this.value,
    required this.unit,
    required this.referenceRange,
    required this.isAbnormal,
    this.notes,
    this.performedByName,
    required this.performedAt,
    this.verifiedByName,
    this.verifiedAt,
  });

  bool get isVerified => verifiedAt != null && verifiedAt!.isNotEmpty;

  factory LabOrderResultItem.fromDto(
    Map<String, dynamic> json, {
    required String orderId,
    required String orderNumber,
    required String patientId,
    required String patientName,
    required String patientPid,
  }) {
    return LabOrderResultItem(
      id: (json['id'] as String?) ?? '',
      orderId: orderId,
      orderNumber: orderNumber,
      patientId: patientId,
      patientName: patientName,
      patientPid: patientPid,
      testName: (json['testName'] as String?) ?? 'Lab Parameter',
      testCategory: (json['testCategory'] as String?) ?? 'General Lab',
      value: (json['value'] as String?) ?? '',
      unit: (json['unit'] as String?) ?? '',
      referenceRange: (json['referenceRange'] as String?) ?? '',
      isAbnormal: json['isAbnormal'] == true,
      notes: json['notes'] as String?,
      performedByName: json['performedByName'] as String?,
      performedAt: (json['performedAt'] as String?) ?? '',
      verifiedByName: json['verifiedByName'] as String?,
      verifiedAt: json['verifiedAt'] as String?,
    );
  }
}

// ─── Lab Test Order DTO ───────────────────────────────────────────────────────

class LabTestOrder {
  final String id;
  final String orderNumber;
  final String patientId;
  final String patientName;
  final String patientPid;
  final String? patientGender;
  final String? patientDateOfBirth;
  final String? patientPhone;
  final String? patientEmail;
  final String? patientAddress;
  final String? patientCity;
  final String? patientBloodType;
  final String? patientAllergies;
  final LabPriority priority;
  final LabOrderStatus status;
  final String rawStatus;
  final String? clinicalNotes;
  final String orderedAt;
  final String? orderingDoctorId;
  final String orderingDoctor;
  final List<LabRequestedTest> requestedTests;
  final List<LabOrderSampleItem> samples;
  final List<LabOrderResultItem> results;

  const LabTestOrder({
    required this.id,
    required this.orderNumber,
    required this.patientId,
    required this.patientName,
    required this.patientPid,
    this.patientGender,
    this.patientDateOfBirth,
    this.patientPhone,
    this.patientEmail,
    this.patientAddress,
    this.patientCity,
    this.patientBloodType,
    this.patientAllergies,
    required this.priority,
    required this.status,
    required this.rawStatus,
    this.clinicalNotes,
    required this.orderedAt,
    this.orderingDoctorId,
    required this.orderingDoctor,
    this.requestedTests = const [],
    this.samples = const [],
    this.results = const [],
  });

  String get primaryTestName {
    if (requestedTests.isNotEmpty) {
      if (requestedTests.length == 1) return requestedTests.first.testName;
      return '${requestedTests.first.testName} (+${requestedTests.length - 1})';
    }
    if (results.isNotEmpty) {
      if (results.length == 1) return results.first.testName;
      return '${results.first.testName} (+${results.length - 1})';
    }
    if (samples.isNotEmpty) return '${samples.first.sampleType} Panel';
    return 'Laboratory Panel';
  }

  String get department {
    if (requestedTests.isNotEmpty) return requestedTests.first.testCategory;
    if (results.isNotEmpty) return results.first.testCategory;
    if (samples.isNotEmpty) return samples.first.sampleType;
    return 'General Lab';
  }

  String? get sampleId => samples.isNotEmpty ? samples.first.sampleId : null;

  bool get hasAbnormal => results.any((r) => r.isAbnormal);
  bool get hasUnverifiedResults => results.any((r) => !r.isVerified);

  int? get patientAge {
    if (patientDateOfBirth == null || patientDateOfBirth!.isEmpty) return null;
    final dob = DateTime.tryParse(patientDateOfBirth!);
    if (dob == null) return null;
    final diffDays = DateTime.now().difference(dob).inDays;
    return (diffDays / 365.25).floor().clamp(0, 130);
  }

  String get initials {
    final parts = patientName.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length >= 2) {
      return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
    }
    if (parts.isNotEmpty) return parts.first[0].toUpperCase();
    return '?';
  }

  factory LabTestOrder.fromDto(Map<String, dynamic> json) {
    final id = (json['id'] as String?) ?? '';
    final orderNumber = (json['orderNumber'] as String?) ?? '';
    final patientId = (json['patientId'] as String?) ?? '';
    final patientName = (json['patientName'] as String?) ?? 'Patient';
    final patientPid = (json['patientPid'] as String?) ?? '—';
    final rawStatus = (json['status'] as String? ?? 'PENDING').toUpperCase();

    final rawPriority = (json['priority'] as String? ?? 'ROUTINE').toUpperCase();
    final LabPriority priority;
    if (rawPriority == 'STAT') {
      priority = LabPriority.stat;
    } else if (rawPriority == 'URGENT' || rawPriority == 'HIGH') {
      priority = LabPriority.urgent;
    } else {
      priority = LabPriority.routine;
    }

    final LabOrderStatus status;
    switch (rawStatus) {
      case 'COLLECTED':
        status = LabOrderStatus.collected;
        break;
      case 'IN_LAB':
      case 'IN_PROGRESS':
      case 'PROCESSING':
        status = LabOrderStatus.inLab;
        break;
      case 'RESULTED':
        status = LabOrderStatus.resulted;
        break;
      case 'VERIFIED':
      case 'COMPLETED':
        status = LabOrderStatus.verified;
        break;
      case 'CANCELLED':
        status = LabOrderStatus.cancelled;
        break;
      default:
        status = LabOrderStatus.pending;
    }

    final reqTests = (json['requestedTests'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(LabRequestedTest.fromDto)
        .toList();

    final parsedResults = (json['results'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map((r) => LabOrderResultItem.fromDto(
              r,
              orderId: id,
              orderNumber: orderNumber,
              patientId: patientId,
              patientName: patientName,
              patientPid: patientPid,
            ))
        .toList();

    final primaryTest = reqTests.isNotEmpty
        ? reqTests.first.testName
        : parsedResults.isNotEmpty
            ? parsedResults.first.testName
            : 'Laboratory Panel';
    final dept = reqTests.isNotEmpty
        ? reqTests.first.testCategory
        : parsedResults.isNotEmpty
            ? parsedResults.first.testCategory
            : 'General Lab';

    final parsedSamples = (json['samples'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map((s) => LabOrderSampleItem.fromDto(
              s,
              orderId: id,
              orderNumber: orderNumber,
              orderStatus: rawStatus,
              patientId: patientId,
              patientName: patientName,
              patientPid: patientPid,
              primaryTestName: primaryTest,
              department: dept,
              priority: priority,
            ))
        .toList();

    return LabTestOrder(
      id: id,
      orderNumber: orderNumber,
      patientId: patientId,
      patientName: patientName,
      patientPid: patientPid,
      patientGender: json['patientGender'] as String?,
      patientDateOfBirth: json['patientDateOfBirth'] as String?,
      patientPhone: json['patientPhone'] as String?,
      patientEmail: json['patientEmail'] as String?,
      patientAddress: json['patientAddress'] as String?,
      patientCity: json['patientCity'] as String?,
      patientBloodType: json['patientBloodType'] as String?,
      patientAllergies: json['patientAllergies'] as String?,
      priority: priority,
      status: status,
      rawStatus: rawStatus,
      clinicalNotes: json['clinicalNotes'] as String?,
      orderedAt: (json['orderedAt'] as String?) ?? '',
      orderingDoctorId: json['orderingDoctorId'] as String?,
      orderingDoctor: (json['orderingDoctorName'] as String?) ?? 'Attending Physician',
      requestedTests: reqTests,
      samples: parsedSamples,
      results: parsedResults,
    );
  }
}

// ─── Patient Lookup Record ────────────────────────────────────────────────────

class LabPatientRecord {
  final String id;
  final String pid;
  final String fullName;
  final String? gender;
  final String? dateOfBirth;
  final String? phoneNumber;
  final String? email;
  final String? address;
  final String? city;
  final String? bloodType;
  final String? allergies;
  final String? emergencyContactName;
  final String? emergencyContactPhone;
  final String status;

  const LabPatientRecord({
    required this.id,
    required this.pid,
    required this.fullName,
    this.gender,
    this.dateOfBirth,
    this.phoneNumber,
    this.email,
    this.address,
    this.city,
    this.bloodType,
    this.allergies,
    this.emergencyContactName,
    this.emergencyContactPhone,
    this.status = 'ACTIVE',
  });

  int? get age {
    if (dateOfBirth == null || dateOfBirth!.isEmpty) return null;
    final dob = DateTime.tryParse(dateOfBirth!);
    if (dob == null) return null;
    return (DateTime.now().difference(dob).inDays / 365.25).floor().clamp(0, 130);
  }

  factory LabPatientRecord.fromDto(Map<String, dynamic> json) {
    final full = (json['fullName'] as String?) ??
        '${json['firstName'] ?? ''} ${json['lastName'] ?? ''}'.trim();
    return LabPatientRecord(
      id: (json['id'] as String?) ?? '',
      pid: (json['pid'] as String?) ?? '—',
      fullName: full.isNotEmpty ? full : 'Patient',
      gender: json['gender'] as String?,
      dateOfBirth: json['dateOfBirth'] as String?,
      phoneNumber: json['phoneNumber'] as String?,
      email: json['email'] as String?,
      address: json['address'] as String?,
      city: json['city'] as String?,
      bloodType: json['bloodType'] as String?,
      allergies: json['allergies'] as String?,
      emergencyContactName: json['emergencyContactName'] as String?,
      emergencyContactPhone: json['emergencyContactPhone'] as String?,
      status: (json['status'] as String?) ?? 'ACTIVE',
    );
  }
}

// ─── Panic / Abnormal Live Alert ──────────────────────────────────────────────

class LabPanicAlert {
  final String id;
  final String orderId;
  final String orderNumber;
  final String title;
  final String parameter;
  final String value;
  final String referenceRange;
  final String patientName;
  final String patientPid;
  final String doctorName;
  final String timestamp;
  final bool isVerified;

  const LabPanicAlert({
    required this.id,
    required this.orderId,
    required this.orderNumber,
    required this.title,
    required this.parameter,
    required this.value,
    required this.referenceRange,
    required this.patientName,
    required this.patientPid,
    required this.doctorName,
    required this.timestamp,
    this.isVerified = false,
  });
}

// ─── Local Bench Inventory & QC Models ────────────────────────────────────────

class LabInventoryItem {
  final String id;
  final String name;
  final String category;
  final String lotNumber;
  final int currentStock;
  final int minimumThreshold;
  final String unit;
  final String expiryDate;

  const LabInventoryItem({
    required this.id,
    required this.name,
    required this.category,
    required this.lotNumber,
    required this.currentStock,
    required this.minimumThreshold,
    required this.unit,
    required this.expiryDate,
  });

  bool get isLowStock => currentStock <= minimumThreshold;

  bool get isExpiringSoon {
    if (expiryDate.isEmpty) return false;
    final exp = DateTime.tryParse(expiryDate);
    if (exp == null) return false;
    return exp.difference(DateTime.now()).inDays <= 30;
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'category': category,
        'lotNumber': lotNumber,
        'currentStock': currentStock,
        'minimumThreshold': minimumThreshold,
        'unit': unit,
        'expiryDate': expiryDate,
      };

  factory LabInventoryItem.fromJson(Map<String, dynamic> json) => LabInventoryItem(
        id: (json['id'] as String?) ?? '',
        name: (json['name'] as String?) ?? '',
        category: (json['category'] as String?) ?? 'Reagent',
        lotNumber: (json['lotNumber'] as String?) ?? '',
        currentStock: (json['currentStock'] as num?)?.toInt() ?? 0,
        minimumThreshold: (json['minimumThreshold'] as num?)?.toInt() ?? 0,
        unit: (json['unit'] as String?) ?? 'units',
        expiryDate: (json['expiryDate'] as String?) ?? '',
      );
}

class LabAnalyzerQcItem {
  final String id;
  final String instrument;
  final String department;
  final String qcLot;
  final String calibratedAt;
  final String nextDueDate;

  const LabAnalyzerQcItem({
    required this.id,
    required this.instrument,
    required this.department,
    required this.qcLot,
    required this.calibratedAt,
    required this.nextDueDate,
  });

  String get computedStatus {
    final due = DateTime.tryParse(nextDueDate);
    if (due == null) return 'Calibrated';
    final days = due.difference(DateTime.now()).inDays;
    if (days < 0) return 'Overdue';
    if (days <= 7) return 'Due Soon';
    return 'Calibrated';
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'instrument': instrument,
        'department': department,
        'qcLot': qcLot,
        'calibratedAt': calibratedAt,
        'nextDueDate': nextDueDate,
      };

  factory LabAnalyzerQcItem.fromJson(Map<String, dynamic> json) => LabAnalyzerQcItem(
        id: (json['id'] as String?) ?? '',
        instrument: (json['instrument'] as String?) ?? '',
        department: (json['department'] as String?) ?? 'General Lab',
        qcLot: (json['qcLot'] as String?) ?? '',
        calibratedAt: (json['calibratedAt'] as String?) ?? '',
        nextDueDate: (json['nextDueDate'] as String?) ?? '',
      );
}

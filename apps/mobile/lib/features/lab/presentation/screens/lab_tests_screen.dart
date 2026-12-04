import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/auth/auth_provider.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_order_card.dart';
import '../widgets/lab_sheets.dart';

class LabTestsScreen extends ConsumerStatefulWidget {
  final void Function(int)? onNavigateTab;

  const LabTestsScreen({super.key, this.onNavigateTab});

  @override
  ConsumerState<LabTestsScreen> createState() => _LabTestsScreenState();
}

class _LabTestsScreenState extends ConsumerState<LabTestsScreen> {
  String _searchQuery = '';
  String _statusFilter = 'All';
  LabPriority? _selectedPriority;
  final TextEditingController _searchController = TextEditingController();

  static const _statusChips = [
    'All',
    'Pending',
    'Collected',
    'In Lab',
    'Resulted',
    'Verified',
    'Abnormal',
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final labState = ref.watch(labProvider);
    final authUser = ref.watch(authProvider).user;
    final canCreate = userCanCreateLabOrder(authUser);

    final filteredOrders = labState.orders.where((order) {
      if (_statusFilter == 'Pending' &&
          order.status != LabOrderStatus.pending) {
        return false;
      }
      if (_statusFilter == 'Collected' &&
          order.status != LabOrderStatus.collected) {
        return false;
      }
      if (_statusFilter == 'In Lab' && order.status != LabOrderStatus.inLab) {
        return false;
      }
      if (_statusFilter == 'Resulted' &&
          order.status != LabOrderStatus.resulted) {
        return false;
      }
      if (_statusFilter == 'Verified' &&
          order.status != LabOrderStatus.verified) {
        return false;
      }
      if (_statusFilter == 'Abnormal' && !order.hasAbnormal) {
        return false;
      }

      if (_selectedPriority != null && order.priority != _selectedPriority) {
        return false;
      }
      if (_searchQuery.trim().isNotEmpty) {
        final q = _searchQuery.toLowerCase();
        final tests = order.requestedTests
            .map((t) => t.testName.toLowerCase())
            .join(' ');
        final match = order.patientName.toLowerCase().contains(q) ||
            order.primaryTestName.toLowerCase().contains(q) ||
            tests.contains(q) ||
            order.patientPid.toLowerCase().contains(q) ||
            order.orderNumber.toLowerCase().contains(q) ||
            (order.sampleId ?? '').toLowerCase().contains(q);
        if (!match) return false;
      }
      return true;
    }).toList();

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Lab Requisition Queue',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppTheme.textPrimary,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded, color: AppTheme.primary),
            onPressed: labState.isLoading
                ? null
                : () => ref.read(labProvider.notifier).loadFromApi(),
            tooltip: 'Refresh Orders',
          ),
          if (canCreate)
            IconButton(
              icon: const Icon(Icons.add_circle_outline_rounded,
                  color: AppTheme.primary),
              onPressed: () =>
                  _showCreateOrderDialog(context, labState.patients),
              tooltip: 'New Test Order',
            ),
        ],
      ),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  onChanged: (val) => setState(() => _searchQuery = val),
                  decoration: InputDecoration(
                    hintText: 'Search patient, PID, order #, or test...',
                    hintStyle: const TextStyle(
                        fontSize: 13, color: AppTheme.textMuted),
                    prefixIcon: const Icon(Icons.search_rounded,
                        color: AppTheme.textMuted, size: 20),
                    suffixIcon: _searchQuery.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.close_rounded, size: 18),
                            onPressed: () {
                              _searchController.clear();
                              setState(() => _searchQuery = '');
                            },
                          )
                        : null,
                    filled: true,
                    fillColor: AppTheme.surfaceMuted,
                    contentPadding: const EdgeInsets.symmetric(vertical: 10),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  height: 34,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _statusChips.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (context, idx) {
                      final chip = _statusChips[idx];
                      final active = _statusFilter == chip;
                      return GestureDetector(
                        onTap: () => setState(() => _statusFilter = chip),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color:
                                active ? AppTheme.primary : AppTheme.surfaceMuted,
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: Text(
                            chip,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight:
                                  active ? FontWeight.w800 : FontWeight.w600,
                              color: active
                                  ? Colors.white
                                  : AppTheme.textSecondary,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _PriorityChip(
                        label: 'All Priorities',
                        selected: _selectedPriority == null,
                        onTap: () => setState(() => _selectedPriority = null),
                      ),
                      const SizedBox(width: 6),
                      ...LabPriority.values.map((p) => Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: _PriorityChip(
                              label: p.name.toUpperCase(),
                              selected: _selectedPriority == p,
                              onTap: () =>
                                  setState(() => _selectedPriority = p),
                            ),
                          )),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (labState.error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.error_outline,
                        size: 16, color: AppTheme.danger),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(labState.error!,
                          style: const TextStyle(
                              fontSize: 12, color: Color(0xFF991B1B))),
                    ),
                  ],
                ),
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(labProvider.notifier).loadFromApi(),
              child: labState.isLoading && labState.orders.isEmpty
                  ? const Center(
                      child:
                          CircularProgressIndicator(color: AppTheme.primary))
                  : filteredOrders.isEmpty
                      ? ListView(
                          children: const [
                            SizedBox(height: 90),
                            Center(
                              child: Icon(Icons.biotech_outlined,
                                  size: 46, color: AppTheme.textMuted),
                            ),
                            SizedBox(height: 10),
                            Center(
                              child: Text(
                                'No laboratory requisitions match your filters.',
                                style: TextStyle(
                                    color: AppTheme.textMuted, fontSize: 13),
                              ),
                            ),
                          ],
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.all(16),
                          itemCount: filteredOrders.length,
                          itemBuilder: (context, idx) {
                            final order = filteredOrders[idx];
                            return LabOrderCard(
                              order: order,
                              onTap: () =>
                                  showLabOrderDetailSheet(context, order),
                              onAction: () {
                                final sample = order.samples.isNotEmpty
                                    ? order.samples.first
                                    : null;
                                if (order.status == LabOrderStatus.pending &&
                                    sample != null) {
                                  showCollectSampleSheet(
                                      context, order, sample);
                                } else if (order.status ==
                                        LabOrderStatus.collected &&
                                    sample != null) {
                                  showReceiveSampleSheet(
                                      context, order, sample);
                                } else if (order.status ==
                                    LabOrderStatus.inLab) {
                                  showRecordOrEditResultSheet(context, order);
                                } else {
                                  showLabOrderDetailSheet(context, order);
                                }
                              },
                            );
                          },
                        ),
            ),
          ),
        ],
      ),
    );
  }

  void _showCreateOrderDialog(
      BuildContext context, List<LabPatientRecord> patients) {
    if (patients.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No patient records available yet.')),
      );
      return;
    }
    String selectedPatientId = patients.first.id;
    final testCtrl = TextEditingController(text: 'Complete Blood Count (CBC)');
    final categoryCtrl = TextEditingController(text: 'Hematology');
    String sampleType = 'Blood';
    String priority = 'ROUTINE';
    final notesCtrl = TextEditingController();
    bool submitting = false;

    showDialog<void>(
      context: context,
      builder: (dialogCtx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('New Laboratory Requisition',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: selectedPatientId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'Patient *',
                    border: OutlineInputBorder(),
                  ),
                  items: patients
                      .map((p) => DropdownMenuItem(
                            value: p.id,
                            child: Text('${p.fullName} (${p.pid})',
                                overflow: TextOverflow.ellipsis),
                          ))
                      .toList(),
                  onChanged: (val) {
                    if (val != null) {
                      setDialogState(() => selectedPatientId = val);
                    }
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: testCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Test Panel *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: categoryCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Category',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: sampleType,
                        decoration: const InputDecoration(
                          labelText: 'Sample',
                          border: OutlineInputBorder(),
                        ),
                        items: const ['Blood', 'Urine', 'Stool', 'Swab', 'Serum']
                            .map((s) =>
                                DropdownMenuItem(value: s, child: Text(s)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) setDialogState(() => sampleType = v);
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: priority,
                        decoration: const InputDecoration(
                          labelText: 'Priority',
                          border: OutlineInputBorder(),
                        ),
                        items: const ['ROUTINE', 'URGENT', 'STAT']
                            .map((p) =>
                                DropdownMenuItem(value: p, child: Text(p)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) setDialogState(() => priority = v);
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: 'Clinical Notes',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogCtx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: submitting
                  ? null
                  : () async {
                      if (testCtrl.text.trim().isEmpty) return;
                      setDialogState(() => submitting = true);
                      try {
                        await ref.read(labProvider.notifier).createOrder(
                              patientId: selectedPatientId,
                              testName: testCtrl.text,
                              testCategory: categoryCtrl.text,
                              sampleType: sampleType,
                              priority: priority,
                              clinicalNotes: notesCtrl.text,
                            );
                        if (dialogCtx.mounted) Navigator.pop(dialogCtx);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content:
                                  Text('Laboratory requisition created.'),
                              backgroundColor: AppTheme.success,
                            ),
                          );
                        }
                      } catch (e) {
                        setDialogState(() => submitting = false);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                  e.toString().replaceFirst('Exception: ', '')),
                              backgroundColor: AppTheme.danger,
                            ),
                          );
                        }
                      }
                    },
              style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary),
              child: Text(submitting ? 'Submitting...' : 'Create Order',
                  style: const TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
  }
}

class _PriorityChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _PriorityChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFF0F172A) : Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: selected ? const Color(0xFF0F172A) : AppTheme.border,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            color: selected ? Colors.white : AppTheme.textSecondary,
          ),
        ),
      ),
    );
  }
}

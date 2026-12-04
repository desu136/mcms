import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';

void _showSnack(BuildContext context, String msg, {bool isError = false}) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(msg),
      backgroundColor: isError ? AppTheme.danger : AppTheme.success,
      behavior: SnackBarBehavior.floating,
    ),
  );
}

// ─── 1. Full Order Clinical Context & Workflow Sheet ──────────────────────────

void showLabOrderDetailSheet(BuildContext context, LabTestOrder initialOrder) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _LabOrderDetailSheet(orderId: initialOrder.id, fallbackOrder: initialOrder),
  );
}

class _LabOrderDetailSheet extends ConsumerWidget {
  final String orderId;
  final LabTestOrder fallbackOrder;

  const _LabOrderDetailSheet({
    required this.orderId,
    required this.fallbackOrder,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final labState = ref.watch(labProvider);
    final order = labState.orders.firstWhere(
      (o) => o.id == orderId,
      orElse: () => fallbackOrder,
    );
    final isBusy = labState.isSubmitting;
    final sample = order.samples.isNotEmpty ? order.samples.first : null;
    final ageLabel =
        order.patientAge != null ? '${order.patientAge} yrs' : 'Age N/A';

    return DraggableScrollableSheet(
      initialChildSize: 0.85,
      minChildSize: 0.55,
      maxChildSize: 0.95,
      expand: false,
      builder: (ctx, scrollController) => Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 12, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.orderNumber,
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.primary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          order.primaryTestName,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                controller: scrollController,
                padding: const EdgeInsets.all(20),
                children: [
                  // Patient Clinical Card
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppTheme.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                order.patientName,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: AppTheme.textPrimary,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: AppTheme.primaryLight,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                order.rawStatus,
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  color: AppTheme.primary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'PID: ${order.patientPid} • $ageLabel • ${formatGenderLabel(order.patientGender)}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppTheme.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            _InfoChip(
                              icon: Icons.bloodtype_rounded,
                              label: 'Blood: ${order.patientBloodType ?? 'Not recorded'}',
                            ),
                            if (order.patientPhone != null &&
                                order.patientPhone!.isNotEmpty)
                              _InfoChip(
                                icon: Icons.phone_rounded,
                                label: order.patientPhone!,
                              ),
                            _InfoChip(
                              icon: Icons.medical_services_rounded,
                              label: 'Dr: ${order.orderingDoctor}',
                            ),
                          ],
                        ),
                        if (order.patientAllergies != null &&
                            order.patientAllergies!.trim().isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFF1F2),
                              borderRadius: BorderRadius.circular(8),
                              border:
                                  Border.all(color: const Color(0xFFFECDD3)),
                            ),
                            child: Text(
                              'Allergies: ${order.patientAllergies}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFFBE123C),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),

                  if (order.clinicalNotes != null &&
                      order.clinicalNotes!.trim().isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'CLINICAL INDICATION / NOTES',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E40AF),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            order.clinicalNotes!,
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],

                  if (order.requestedTests.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    const Text(
                      'Requested Diagnostic Panels',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: order.requestedTests
                          .map((t) => Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(
                                  color: AppTheme.surfaceMuted,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: AppTheme.border),
                                ),
                                child: Text(
                                  '${t.testName} (${t.sampleType})',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: AppTheme.textPrimary,
                                  ),
                                ),
                              ))
                          .toList(),
                    ),
                  ],

                  const SizedBox(height: 16),
                  const Text(
                    'Workflow Progression',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  _WorkflowRow(
                    title: 'Ordered by Physician',
                    time: formatLabDateTime(order.orderedAt),
                    done: true,
                  ),
                  _WorkflowRow(
                    title: 'Specimen Collected (${sample?.sampleId ?? 'Pending'})',
                    time: formatLabDateTime(sample?.collectedAt),
                    done: sample?.collectedAt != null,
                  ),
                  _WorkflowRow(
                    title: 'Received on Lab Bench (IN_LAB)',
                    time: formatLabDateTime(sample?.receivedAt),
                    done: sample?.receivedAt != null ||
                        order.status == LabOrderStatus.inLab ||
                        order.status == LabOrderStatus.resulted ||
                        order.status == LabOrderStatus.verified,
                  ),
                  _WorkflowRow(
                    title: 'Analytical Results Entered',
                    time: order.results.isNotEmpty
                        ? formatLabDateTime(order.results.first.performedAt)
                        : '—',
                    done: order.results.isNotEmpty,
                  ),
                  _WorkflowRow(
                    title: 'Verified & Released to Doctor',
                    time: order.results.isNotEmpty &&
                            order.results.first.verifiedAt != null
                        ? formatLabDateTime(order.results.first.verifiedAt)
                        : '—',
                    done: order.status == LabOrderStatus.verified,
                  ),

                  if (order.results.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Recorded Laboratory Findings',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ...order.results.map((r) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: r.isAbnormal
                                ? const Color(0xFFFEF2F2)
                                : Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: r.isAbnormal
                                  ? const Color(0xFFFECDD3)
                                  : AppTheme.border,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Text(
                                      r.testName,
                                      style: const TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w800,
                                        color: AppTheme.textPrimary,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    '${r.value} ${r.unit}'.trim(),
                                    style: TextStyle(
                                      fontFamily: 'monospace',
                                      fontSize: 14,
                                      fontWeight: FontWeight.w900,
                                      color: r.isAbnormal
                                          ? AppTheme.danger
                                          : AppTheme.textPrimary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 3),
                              Text(
                                'Ref: ${r.referenceRange.isNotEmpty ? r.referenceRange : 'N/A'} • ${r.isVerified ? 'Verified by ${r.verifiedByName ?? 'Lab'}' : 'Pending Verification'}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppTheme.textSecondary,
                                ),
                              ),
                              if (r.notes != null && r.notes!.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'Note: ${r.notes}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontStyle: FontStyle.italic,
                                    color: AppTheme.textSecondary,
                                  ),
                                ),
                              ],
                              if (!r.isVerified) ...[
                                const SizedBox(height: 8),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.end,
                                  children: [
                                    TextButton.icon(
                                      onPressed: isBusy
                                          ? null
                                          : () => showRecordOrEditResultSheet(
                                                context,
                                                order,
                                                existing: r,
                                              ),
                                      icon: const Icon(Icons.edit_rounded,
                                          size: 14),
                                      label: const Text('Edit'),
                                    ),
                                    const SizedBox(width: 6),
                                    ElevatedButton(
                                      onPressed: isBusy
                                          ? null
                                          : () async {
                                              try {
                                                await ref
                                                    .read(labProvider.notifier)
                                                    .verifyResult(
                                                        order.id, r.id);
                                                if (context.mounted) {
                                                  _showSnack(context,
                                                      'Verified ${r.testName}.');
                                                }
                                              } catch (e) {
                                                if (context.mounted) {
                                                  _showSnack(
                                                      context,
                                                      e.toString().replaceFirst(
                                                          'Exception: ', ''),
                                                      isError: true);
                                                }
                                              }
                                            },
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: AppTheme.success,
                                        foregroundColor: Colors.white,
                                        minimumSize: const Size(0, 30),
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 10),
                                      ),
                                      child: const Text('Verify',
                                          style: TextStyle(fontSize: 11)),
                                    ),
                                  ],
                                ),
                              ],
                            ],
                          ),
                        )),
                  ],
                ],
              ),
            ),

            // Bottom Action Bar
            SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: AppTheme.border)),
                ),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (order.status == LabOrderStatus.pending && sample != null)
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: isBusy
                              ? null
                              : () => showCollectSampleSheet(
                                  context, order, sample),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.primary,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          icon: const Icon(Icons.water_drop_rounded, size: 18),
                          label: const Text('Collect Specimen',
                              style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                    if (order.status == LabOrderStatus.collected &&
                        sample != null)
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: isBusy
                              ? null
                              : () => showReceiveSampleSheet(
                                  context, order, sample),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.cyan,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          icon: const Icon(Icons.fact_check_rounded, size: 18),
                          label: const Text('Receive Specimen into Lab (IN_LAB)',
                              style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                    if (order.status == LabOrderStatus.collected ||
                        order.status == LabOrderStatus.inLab ||
                        order.status == LabOrderStatus.resulted)
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: isBusy
                              ? null
                              : () => showRecordOrEditResultSheet(
                                  context, order),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF4F46E5),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          icon: const Icon(Icons.edit_note_rounded, size: 18),
                          label: const Text('Record Analytical Result',
                              style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                    if (order.hasUnverifiedResults &&
                        order.status != LabOrderStatus.cancelled)
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: isBusy
                              ? null
                              : () async {
                                  try {
                                    await ref
                                        .read(labProvider.notifier)
                                        .verifyAllResults(order.id);
                                    if (context.mounted) {
                                      _showSnack(context,
                                          '${order.orderNumber} verified & released to physician.');
                                    }
                                  } catch (e) {
                                    if (context.mounted) {
                                      _showSnack(
                                          context,
                                          e
                                              .toString()
                                              .replaceFirst('Exception: ', ''),
                                          isError: true);
                                    }
                                  }
                                },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.success,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          icon: const Icon(Icons.verified_rounded, size: 18),
                          label: const Text('Verify & Release All to Doctor',
                              style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                    if (order.status == LabOrderStatus.pending)
                      SizedBox(
                        width: double.infinity,
                        child: OutlinedButton(
                          onPressed: isBusy
                              ? null
                              : () async {
                                  try {
                                    await ref
                                        .read(labProvider.notifier)
                                        .updateOrderStatusOrNotes(order.id,
                                            status: 'CANCELLED');
                                    if (context.mounted) {
                                      Navigator.pop(ctx);
                                      _showSnack(context,
                                          'Cancelled order ${order.orderNumber}.');
                                    }
                                  } catch (e) {
                                    if (context.mounted) {
                                      _showSnack(
                                          context,
                                          e
                                              .toString()
                                              .replaceFirst('Exception: ', ''),
                                          isError: true);
                                    }
                                  }
                                },
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppTheme.danger,
                            side: const BorderSide(color: Color(0xFFFECDD3)),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          child: const Text('Cancel Requisition'),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoChip extends StatelessWidget {
  final IconData icon;
  final String label;

  const _InfoChip({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppTheme.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: AppTheme.primary),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: AppTheme.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _WorkflowRow extends StatelessWidget {
  final String title;
  final String time;
  final bool done;

  const _WorkflowRow({
    required this.title,
    required this.time,
    required this.done,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Icon(
            done ? Icons.check_circle_rounded : Icons.radio_button_unchecked,
            size: 16,
            color: done ? AppTheme.success : AppTheme.textMuted,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              title,
              style: TextStyle(
                fontSize: 12,
                fontWeight: done ? FontWeight.w700 : FontWeight.w500,
                color: done ? AppTheme.textPrimary : AppTheme.textMuted,
              ),
            ),
          ),
          Text(
            time,
            style: const TextStyle(fontSize: 11, color: AppTheme.textMuted),
          ),
        ],
      ),
    );
  }
}

// ─── 2. Collect Specimen Sheet ────────────────────────────────────────────────

void showCollectSampleSheet(
  BuildContext context,
  LabTestOrder order,
  LabOrderSampleItem sample,
) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _CollectSampleSheet(order: order, sample: sample),
  );
}

class _CollectSampleSheet extends ConsumerStatefulWidget {
  final LabTestOrder order;
  final LabOrderSampleItem sample;

  const _CollectSampleSheet({required this.order, required this.sample});

  @override
  ConsumerState<_CollectSampleSheet> createState() =>
      _CollectSampleSheetState();
}

class _CollectSampleSheetState extends ConsumerState<_CollectSampleSheet> {
  late String _sampleType;
  late TextEditingController _barcodeCtrl;
  late TextEditingController _tubeCtrl;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _sampleType = widget.sample.sampleType.isNotEmpty
        ? widget.sample.sampleType
        : 'Blood';
    final defaultCode = widget.sample.sampleId.isNotEmpty
        ? widget.sample.sampleId
        : 'SMP-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}';
    _barcodeCtrl = TextEditingController(text: defaultCode);
    _tubeCtrl = TextEditingController(text: widget.sample.tubeType ?? 'EDTA Purple Top');
  }

  @override
  void dispose() {
    _barcodeCtrl.dispose();
    _tubeCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Collect Specimen • ${widget.order.orderNumber}',
                style: const TextStyle(
                    fontSize: 16, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 4),
              Text(
                '${widget.order.patientName} (${widget.order.patientPid})',
                style: const TextStyle(
                    fontSize: 12, color: AppTheme.textSecondary),
              ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: ['Blood', 'Urine', 'Stool', 'Swab', 'Sputum', 'Serum']
                        .contains(_sampleType)
                    ? _sampleType
                    : 'Blood',
                decoration: const InputDecoration(
                  labelText: 'Specimen Type',
                  border: OutlineInputBorder(),
                ),
                items: const ['Blood', 'Urine', 'Stool', 'Swab', 'Sputum', 'Serum']
                    .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _sampleType = v);
                },
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _barcodeCtrl,
                decoration: const InputDecoration(
                  labelText: 'Barcode / Sample ID *',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _tubeCtrl,
                decoration: const InputDecoration(
                  labelText: 'Container / Tube Type',
                  border: OutlineInputBorder(),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!,
                    style: const TextStyle(
                        color: AppTheme.danger, fontSize: 12)),
              ],
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _submitting
                    ? null
                    : () async {
                        if (_barcodeCtrl.text.trim().isEmpty) {
                          setState(() => _error = 'Sample barcode is required.');
                          return;
                        }
                        setState(() {
                          _submitting = true;
                          _error = null;
                        });
                        try {
                          await ref.read(labProvider.notifier).collectSample(
                                widget.order.id,
                                widget.sample.id,
                                sampleType: _sampleType,
                                sampleBarcode: _barcodeCtrl.text,
                                tubeType: _tubeCtrl.text,
                              );
                          if (context.mounted) {
                            Navigator.pop(context);
                            _showSnack(context,
                                'Collected specimen ${_barcodeCtrl.text.trim()}.');
                          }
                        } catch (e) {
                          setState(() {
                            _error = e.toString().replaceFirst('Exception: ', '');
                            _submitting = false;
                          });
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                ),
                child: Text(_submitting ? 'Saving...' : 'Confirm Specimen Draw'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ─── 3. Receive Sample at Lab Bench Sheet ─────────────────────────────────────

void showReceiveSampleSheet(
  BuildContext context,
  LabTestOrder order,
  LabOrderSampleItem sample,
) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _ReceiveSampleSheet(order: order, sample: sample),
  );
}

class _ReceiveSampleSheet extends ConsumerStatefulWidget {
  final LabTestOrder order;
  final LabOrderSampleItem sample;

  const _ReceiveSampleSheet({required this.order, required this.sample});

  @override
  ConsumerState<_ReceiveSampleSheet> createState() =>
      _ReceiveSampleSheetState();
}

class _ReceiveSampleSheetState extends ConsumerState<_ReceiveSampleSheet> {
  final _notesCtrl = TextEditingController(
      text: 'Specimen seal intact and accepted on lab bench.');
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _notesCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Receive on Lab Bench • ${widget.sample.sampleId}',
                style: const TextStyle(
                    fontSize: 16, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 4),
              Text(
                '${widget.order.patientName} • ${widget.order.primaryTestName}',
                style: const TextStyle(
                    fontSize: 12, color: AppTheme.textSecondary),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Accession / Condition Notes',
                  border: OutlineInputBorder(),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!,
                    style: const TextStyle(
                        color: AppTheme.danger, fontSize: 12)),
              ],
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _submitting
                    ? null
                    : () async {
                        setState(() {
                          _submitting = true;
                          _error = null;
                        });
                        try {
                          await ref.read(labProvider.notifier).receiveSample(
                                widget.order.id,
                                widget.sample.id,
                                notes: _notesCtrl.text,
                              );
                          if (context.mounted) {
                            Navigator.pop(context);
                            _showSnack(context,
                                'Sample ${widget.sample.sampleId} received (IN_LAB).');
                          }
                        } catch (e) {
                          setState(() {
                            _error = e.toString().replaceFirst('Exception: ', '');
                            _submitting = false;
                          });
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.cyan,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                ),
                child: Text(
                    _submitting ? 'Receiving...' : 'Mark Received in Lab'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ─── 4. Record or Edit Analytical Result Sheet ────────────────────────────────

void showRecordOrEditResultSheet(
  BuildContext context,
  LabTestOrder order, {
  LabOrderResultItem? existing,
}) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _RecordResultSheet(order: order, existing: existing),
  );
}

class _RecordResultSheet extends ConsumerStatefulWidget {
  final LabTestOrder order;
  final LabOrderResultItem? existing;

  const _RecordResultSheet({required this.order, this.existing});

  @override
  ConsumerState<_RecordResultSheet> createState() => _RecordResultSheetState();
}

class _RecordResultSheetState extends ConsumerState<_RecordResultSheet> {
  late TextEditingController _testCtrl;
  late TextEditingController _catCtrl;
  late TextEditingController _valCtrl;
  late TextEditingController _unitCtrl;
  late TextEditingController _refCtrl;
  late TextEditingController _notesCtrl;
  late bool _isAbnormal;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final ex = widget.existing;
    final nextReq = widget.order.requestedTests.isNotEmpty
        ? widget.order.requestedTests.first
        : null;

    _testCtrl = TextEditingController(
        text: ex?.testName ?? nextReq?.testName ?? widget.order.primaryTestName);
    _catCtrl = TextEditingController(
        text: ex?.testCategory ?? nextReq?.testCategory ?? widget.order.department);
    _valCtrl = TextEditingController(text: ex?.value ?? '');
    _unitCtrl = TextEditingController(text: ex?.unit ?? '');
    _refCtrl = TextEditingController(text: ex?.referenceRange ?? '');
    _notesCtrl = TextEditingController(text: ex?.notes ?? '');
    _isAbnormal = ex?.isAbnormal ?? false;
  }

  @override
  void dispose() {
    _testCtrl.dispose();
    _catCtrl.dispose();
    _valCtrl.dispose();
    _unitCtrl.dispose();
    _refCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final isEdit = widget.existing != null;

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                isEdit
                    ? 'Edit Unverified Result • ${widget.order.orderNumber}'
                    : 'Enter Lab Result • ${widget.order.orderNumber}',
                style: const TextStyle(
                    fontSize: 16, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 4),
              Text(
                '${widget.order.patientName} (${widget.order.patientPid})',
                style: const TextStyle(
                    fontSize: 12, color: AppTheme.textSecondary),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _testCtrl,
                decoration: const InputDecoration(
                  labelText: 'Test Parameter *',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _catCtrl,
                decoration: const InputDecoration(
                  labelText: 'Category / Section',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: TextField(
                      controller: _valCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Measured Value *',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: _unitCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Unit',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _refCtrl,
                decoration: const InputDecoration(
                  labelText: 'Reference Range',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 6),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                value: _isAbnormal,
                activeTrackColor: AppTheme.danger,
                onChanged: (v) => setState(() => _isAbnormal = v),
                title: const Text(
                  'Flag as Abnormal / Critical Value',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                ),
              ),
              TextField(
                controller: _notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Observations & Bench Notes',
                  border: OutlineInputBorder(),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!,
                    style: const TextStyle(
                        color: AppTheme.danger, fontSize: 12)),
              ],
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _submitting
                    ? null
                    : () async {
                        if (_testCtrl.text.trim().isEmpty ||
                            _valCtrl.text.trim().isEmpty) {
                          setState(() => _error =
                              'Parameter name and measured value are required.');
                          return;
                        }
                        setState(() {
                          _submitting = true;
                          _error = null;
                        });
                        try {
                          final notifier = ref.read(labProvider.notifier);
                          if (isEdit) {
                            await notifier.updateResult(
                              widget.order.id,
                              widget.existing!.id,
                              testName: _testCtrl.text,
                              testCategory: _catCtrl.text,
                              value: _valCtrl.text,
                              unit: _unitCtrl.text,
                              referenceRange: _refCtrl.text,
                              isAbnormal: _isAbnormal,
                              notes: _notesCtrl.text,
                            );
                          } else {
                            await notifier.recordResult(
                              widget.order.id,
                              testName: _testCtrl.text,
                              testCategory: _catCtrl.text,
                              value: _valCtrl.text,
                              unit: _unitCtrl.text,
                              referenceRange: _refCtrl.text,
                              isAbnormal: _isAbnormal,
                              notes: _notesCtrl.text,
                            );
                          }
                          if (context.mounted) {
                            Navigator.pop(context);
                            _showSnack(
                              context,
                              isEdit
                                  ? 'Updated finding for ${_testCtrl.text.trim()}.'
                                  : 'Recorded result for ${widget.order.orderNumber}.',
                            );
                          }
                        } catch (e) {
                          setState(() {
                            _error = e.toString().replaceFirst('Exception: ', '');
                            _submitting = false;
                          });
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                ),
                child: Text(_submitting
                    ? 'Saving...'
                    : isEdit
                        ? 'Update Finding'
                        : 'Save Analytical Result'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ─── 5. Barcode / Accession Lookup Sheet ──────────────────────────────────────

void showBarcodeLookupSheet(BuildContext context) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => const _BarcodeLookupSheet(),
  );
}

class _BarcodeLookupSheet extends ConsumerStatefulWidget {
  const _BarcodeLookupSheet();

  @override
  ConsumerState<_BarcodeLookupSheet> createState() =>
      _BarcodeLookupSheetState();
}

class _BarcodeLookupSheetState extends ConsumerState<_BarcodeLookupSheet> {
  final _codeCtrl = TextEditingController();
  String? _statusMsg;
  bool _isErr = false;
  bool _busy = false;

  @override
  void dispose() {
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _lookup() async {
    final q = _codeCtrl.text.trim().toLowerCase();
    if (q.isEmpty) return;

    final orders = ref.read(labProvider).orders;
    LabTestOrder? match;
    for (final o in orders) {
      if (o.orderNumber.toLowerCase() == q ||
          o.samples.any((s) => s.sampleId.toLowerCase() == q)) {
        match = o;
        break;
      }
    }

    if (match == null) {
      setState(() {
        _isErr = true;
        _statusMsg = 'No active order or specimen matches "${_codeCtrl.text.trim()}".';
      });
      return;
    }

    final matchedSample = match.samples.firstWhere(
      (s) => s.sampleId.toLowerCase() == q,
      orElse: () => match!.samples.isNotEmpty
          ? match.samples.first
          : LabOrderSampleItem(
              id: '',
              orderId: match.id,
              orderNumber: match.orderNumber,
              sampleId: match.orderNumber,
              sampleType: 'Blood',
              patientId: match.patientId,
              patientName: match.patientName,
              patientPid: match.patientPid,
              testName: match.primaryTestName,
              department: match.department,
              status: LabSampleStatus.pendingCollection,
            ),
    );

    if (matchedSample.status == LabSampleStatus.collected &&
        matchedSample.id.isNotEmpty) {
      setState(() {
        _busy = true;
        _isErr = false;
        _statusMsg = null;
      });
      try {
        await ref.read(labProvider.notifier).receiveSample(
              match.id,
              matchedSample.id,
              notes: 'Received via mobile accession lookup',
            );
        if (mounted) {
          Navigator.pop(context);
          _showSnack(
            context,
            'Specimen ${matchedSample.sampleId} (${match.patientName}) received in Lab Bench.',
          );
        }
      } catch (e) {
        setState(() {
          _busy = false;
          _isErr = true;
          _statusMsg = e.toString().replaceFirst('Exception: ', '');
        });
      }
    } else {
      Navigator.pop(context);
      showLabOrderDetailSheet(context, match);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Barcode / Order Accession Lookup',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            const Text(
              'Enter a specimen barcode (SMP-...) or order number (LAB-...) to receive collected specimens into the lab bench or inspect the requisition.',
              style: TextStyle(fontSize: 12, color: AppTheme.textSecondary),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _codeCtrl,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _lookup(),
              decoration: const InputDecoration(
                labelText: 'Sample ID or Order Number',
                prefixIcon: Icon(Icons.qr_code_scanner_rounded),
                border: OutlineInputBorder(),
              ),
            ),
            if (_statusMsg != null) ...[
              const SizedBox(height: 10),
              Text(
                _statusMsg!,
                style: TextStyle(
                  fontSize: 12,
                  color: _isErr ? AppTheme.danger : AppTheme.success,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 14),
            ElevatedButton(
              onPressed: _busy ? null : _lookup,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 13),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              child: Text(_busy ? 'Processing...' : 'Lookup / Receive Specimen'),
            ),
          ],
        ),
      ),
    );
  }
}


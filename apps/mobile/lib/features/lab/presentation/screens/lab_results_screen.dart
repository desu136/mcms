import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_sheets.dart';

class LabResultsScreen extends ConsumerStatefulWidget {
  const LabResultsScreen({super.key});

  @override
  ConsumerState<LabResultsScreen> createState() => _LabResultsScreenState();
}

class _LabResultsScreenState extends ConsumerState<LabResultsScreen> {
  String _selectedStatus = 'All';
  String _searchQuery = '';
  final _searchCtrl = TextEditingController();

  static const _tabs = [
    'All',
    'Ready Entry',
    'Pending Verify',
    'Abnormal',
    'Verified',
  ];

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final labState = ref.watch(labProvider);
    final orders = labState.orders
        .where((o) => o.status != LabOrderStatus.cancelled)
        .toList();

    final filteredOrders = orders.where((o) {
      if (_selectedStatus == 'Ready Entry' &&
          !(o.status == LabOrderStatus.inLab ||
              o.status == LabOrderStatus.collected)) {
        return false;
      }
      if (_selectedStatus == 'Pending Verify' &&
          !(o.status == LabOrderStatus.resulted || o.hasUnverifiedResults)) {
        return false;
      }
      if (_selectedStatus == 'Abnormal' && !o.hasAbnormal) {
        return false;
      }
      if (_selectedStatus == 'Verified' && o.status != LabOrderStatus.verified) {
        return false;
      }

      if (_searchQuery.trim().isNotEmpty) {
        final q = _searchQuery.toLowerCase();
        final resNames =
            o.results.map((r) => r.testName.toLowerCase()).join(' ');
        return o.patientName.toLowerCase().contains(q) ||
            o.patientPid.toLowerCase().contains(q) ||
            o.orderNumber.toLowerCase().contains(q) ||
            o.primaryTestName.toLowerCase().contains(q) ||
            resNames.contains(q);
      }
      return true;
    }).toList();

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Result Entry & Verification',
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
                  controller: _searchCtrl,
                  onChanged: (v) => setState(() => _searchQuery = v),
                  decoration: InputDecoration(
                    hintText: 'Search patient, order #, or test parameter...',
                    hintStyle: const TextStyle(
                        fontSize: 13, color: AppTheme.textMuted),
                    prefixIcon: const Icon(Icons.search_rounded,
                        color: AppTheme.textMuted, size: 20),
                    suffixIcon: _searchQuery.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.close_rounded, size: 18),
                            onPressed: () {
                              _searchCtrl.clear();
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
                  height: 32,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _tabs.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (ctx, i) => _buildStatusPill(_tabs[i]),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(labProvider.notifier).loadFromApi(),
              child: filteredOrders.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 90),
                        Center(
                          child: Icon(Icons.fact_check_outlined,
                              size: 46, color: AppTheme.textMuted),
                        ),
                        SizedBox(height: 10),
                        Center(
                          child: Text(
                            'No results or active orders in this view.',
                            style: TextStyle(
                                color: AppTheme.textMuted, fontSize: 13),
                          ),
                        ),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: filteredOrders.length,
                      itemBuilder: (context, index) =>
                          _buildOrderResultCard(context, filteredOrders[index], labState.isSubmitting),
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusPill(String status) {
    final isSelected = _selectedStatus == status;
    return GestureDetector(
      onTap: () => setState(() => _selectedStatus = status),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? AppTheme.primary : AppTheme.surfaceMuted,
          borderRadius: BorderRadius.circular(20),
        ),
        child: Text(
          status,
          style: TextStyle(
            fontSize: 12,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppTheme.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildOrderResultCard(
      BuildContext context, LabTestOrder order, bool isSubmitting) {
    final bool canEnterResult = order.status == LabOrderStatus.collected ||
        order.status == LabOrderStatus.inLab ||
        order.status == LabOrderStatus.resulted;
    final bool hasUnverified = order.hasUnverifiedResults;

    return GestureDetector(
      onTap: () => showLabOrderDetailSheet(context, order),
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: order.hasAbnormal ? AppTheme.danger : AppTheme.border,
            width: order.hasAbnormal ? 1.5 : 1,
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.02),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  order.orderNumber,
                  style: const TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.primary,
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: order.status == LabOrderStatus.verified
                        ? AppTheme.successLight
                        : order.hasAbnormal
                            ? AppTheme.dangerLight
                            : AppTheme.warningLight,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    order.rawStatus,
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: order.status == LabOrderStatus.verified
                          ? AppTheme.success
                          : order.hasAbnormal
                              ? AppTheme.danger
                              : AppTheme.warning,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              order.primaryTestName,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: AppTheme.textPrimary,
              ),
            ),
            Text(
              '${order.patientName} (${order.patientPid}) • ${order.department}',
              style:
                  const TextStyle(fontSize: 12, color: AppTheme.textSecondary),
            ),
            const SizedBox(height: 12),
            const Divider(color: AppTheme.borderLight, height: 1),
            const SizedBox(height: 10),
            if (order.results.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Text(
                  order.status == LabOrderStatus.pending
                      ? 'Awaiting specimen collection & bench receipt before result entry.'
                      : 'No analytical values recorded yet. Tap "Enter Result" below.',
                  style: const TextStyle(
                      fontSize: 12, color: AppTheme.textMuted),
                ),
              )
            else
              Column(
                children: order.results.map((r) {
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                r.testName,
                                style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppTheme.textPrimary),
                              ),
                              Text(
                                'Ref: ${r.referenceRange.isNotEmpty ? r.referenceRange : 'N/A'} • ${r.isVerified ? 'Verified' : 'Unverified'}',
                                style: const TextStyle(
                                    fontSize: 10.5, color: AppTheme.textMuted),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          '${r.value} ${r.unit}'.trim(),
                          style: TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: r.isAbnormal
                                ? AppTheme.danger
                                : AppTheme.textPrimary,
                          ),
                        ),
                        if (!r.isVerified) ...[
                          const SizedBox(width: 6),
                          IconButton(
                            icon: const Icon(Icons.edit_rounded,
                                size: 16, color: AppTheme.primary),
                            tooltip: 'Edit unverified finding',
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(),
                            onPressed: isSubmitting
                                ? null
                                : () => showRecordOrEditResultSheet(
                                      context,
                                      order,
                                      existing: r,
                                    ),
                          ),
                        ],
                      ],
                    ),
                  );
                }).toList(),
              ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.end,
              children: [
                if (canEnterResult)
                  OutlinedButton.icon(
                    onPressed: isSubmitting
                        ? null
                        : () => showRecordOrEditResultSheet(context, order),
                    icon: const Icon(Icons.add_rounded, size: 15),
                    label: Text(
                      order.results.isEmpty ? 'Enter Result' : 'Add Parameter',
                      style: const TextStyle(
                          fontSize: 11.5, fontWeight: FontWeight.w700),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.primary,
                      side: const BorderSide(color: AppTheme.primary),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 6),
                      minimumSize: const Size(0, 32),
                    ),
                  ),
                if (hasUnverified)
                  ElevatedButton.icon(
                    onPressed: isSubmitting
                        ? null
                        : () async {
                            try {
                              await ref
                                  .read(labProvider.notifier)
                                  .verifyAllResults(order.id);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                        '${order.orderNumber} verified & released to physician.'),
                                    backgroundColor: AppTheme.success,
                                  ),
                                );
                              }
                            } catch (e) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(e
                                        .toString()
                                        .replaceFirst('Exception: ', '')),
                                    backgroundColor: AppTheme.danger,
                                  ),
                                );
                              }
                            }
                          },
                    icon: const Icon(Icons.verified_rounded, size: 15),
                    label: const Text('Verify & Release',
                        style: TextStyle(
                            fontSize: 11.5, fontWeight: FontWeight.w700)),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.success,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 6),
                      minimumSize: const Size(0, 32),
                    ),
                  )
                else if (order.status == LabOrderStatus.verified)
                  const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.verified_rounded,
                          size: 15, color: AppTheme.success),
                      SizedBox(width: 4),
                      Text(
                        'Released to Doctor',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.success,
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

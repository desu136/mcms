import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';

class LabOrderCard extends StatelessWidget {
  final LabTestOrder order;
  final VoidCallback? onTap;
  final VoidCallback? onAction;

  const LabOrderCard({
    super.key,
    required this.order,
    this.onTap,
    this.onAction,
  });

  Color get _priorityColor {
    switch (order.priority) {
      case LabPriority.stat:
        return AppTheme.danger;
      case LabPriority.urgent:
        return AppTheme.warning;
      case LabPriority.routine:
        return AppTheme.primary;
    }
  }

  Color get _priorityBg {
    switch (order.priority) {
      case LabPriority.stat:
        return AppTheme.dangerLight;
      case LabPriority.urgent:
        return AppTheme.warningLight;
      case LabPriority.routine:
        return AppTheme.primaryLight;
    }
  }

  String get _statusLabel {
    switch (order.status) {
      case LabOrderStatus.pending:
        return 'Pending Specimen';
      case LabOrderStatus.collected:
        return 'Collected (Await Bench)';
      case LabOrderStatus.inLab:
        return 'In Lab Bench';
      case LabOrderStatus.resulted:
        return 'Resulted (Await Verify)';
      case LabOrderStatus.verified:
        return 'Verified & Released';
      case LabOrderStatus.cancelled:
        return 'Cancelled';
    }
  }

  String get _actionLabel {
    switch (order.status) {
      case LabOrderStatus.pending:
        return 'Collect Sample';
      case LabOrderStatus.collected:
        return 'Receive in Lab';
      case LabOrderStatus.inLab:
        return 'Enter Result';
      case LabOrderStatus.resulted:
        return 'Verify & Release';
      case LabOrderStatus.verified:
      case LabOrderStatus.cancelled:
        return 'View Details';
    }
  }

  @override
  Widget build(BuildContext context) {
    final ageLabel = order.patientAge != null ? '${order.patientAge}y' : 'Age N/A';
    final genderLabel = formatGenderLabel(order.patientGender);

    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: order.hasAbnormal ? const Color(0xFFFECDD3) : AppTheme.border,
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
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppTheme.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Center(
                    child: Text(
                      order.initials,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.primary,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.patientName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${order.patientPid} • $ageLabel • $genderLabel',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppTheme.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: _priorityBg,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: _priorityColor.withValues(alpha: 0.3)),
                  ),
                  child: Text(
                    order.priority.name.toUpperCase(),
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: _priorityColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const Divider(color: AppTheme.borderLight, height: 1),
            const SizedBox(height: 12),
            Text(
              order.primaryTestName,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: AppTheme.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(Icons.biotech_rounded, size: 14, color: AppTheme.cyan),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    '${order.department} • ${order.orderNumber} • ${formatLabDateTime(order.orderedAt)}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppTheme.textSecondary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
            if (order.patientAllergies != null &&
                order.patientAllergies!.trim().isNotEmpty) ...[
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF1F2),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  'Allergy: ${order.patientAllergies}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFFBE123C),
                  ),
                ),
              ),
            ],
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: order.status == LabOrderStatus.verified
                          ? AppTheme.successLight
                          : order.hasAbnormal
                              ? AppTheme.dangerLight
                              : AppTheme.surfaceMuted,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          order.status == LabOrderStatus.verified
                              ? Icons.check_circle_rounded
                              : order.hasAbnormal
                                  ? Icons.warning_amber_rounded
                                  : Icons.hourglass_top_rounded,
                          size: 13,
                          color: order.status == LabOrderStatus.verified
                              ? AppTheme.success
                              : order.hasAbnormal
                                  ? AppTheme.danger
                                  : AppTheme.textSecondary,
                        ),
                        const SizedBox(width: 5),
                        Flexible(
                          child: Text(
                            _statusLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: order.status == LabOrderStatus.verified
                                  ? AppTheme.success
                                  : order.hasAbnormal
                                      ? AppTheme.danger
                                      : AppTheme.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (onAction != null) ...[
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: onAction,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: order.status == LabOrderStatus.verified
                          ? const Color(0xFF0F172A)
                          : AppTheme.primary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      minimumSize: const Size(0, 32),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    child: Text(
                      _actionLabel,
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

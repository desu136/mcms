import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';

class LabSampleCard extends StatelessWidget {
  final LabOrderSampleItem sample;
  final VoidCallback? onTap;
  final VoidCallback? onCollect;
  final VoidCallback? onReceive;

  const LabSampleCard({
    super.key,
    required this.sample,
    this.onTap,
    this.onCollect,
    this.onReceive,
  });

  String get _statusLabel {
    switch (sample.status) {
      case LabSampleStatus.pendingCollection:
        return 'Pending Draw';
      case LabSampleStatus.collected:
        return 'Collected';
      case LabSampleStatus.receivedInLab:
        return 'In Lab Bench';
      case LabSampleStatus.processed:
        return 'Processed';
      case LabSampleStatus.rejected:
        return 'Cancelled';
    }
  }

  Color get _statusColor {
    switch (sample.status) {
      case LabSampleStatus.pendingCollection:
        return AppTheme.warning;
      case LabSampleStatus.collected:
        return AppTheme.cyan;
      case LabSampleStatus.receivedInLab:
        return AppTheme.primary;
      case LabSampleStatus.processed:
        return AppTheme.success;
      case LabSampleStatus.rejected:
        return AppTheme.danger;
    }
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppTheme.border),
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
                Flexible(
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: AppTheme.surfaceMuted,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Icon(Icons.qr_code_2_rounded,
                            size: 16, color: AppTheme.textPrimary),
                      ),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          sample.sampleId,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: _statusColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    _statusLabel,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: _statusColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              sample.patientName,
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
              '${sample.patientPid} • ${sample.orderNumber} • ${sample.testName}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12,
                color: AppTheme.textSecondary,
              ),
            ),
            if (sample.collectedAt != null || sample.receivedAt != null) ...[
              const SizedBox(height: 4),
              Text(
                sample.receivedAt != null
                    ? 'Received in Lab: ${formatLabDateTime(sample.receivedAt)}'
                    : 'Collected: ${formatLabDateTime(sample.collectedAt)}',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppTheme.textMuted,
                ),
              ),
            ],
            const SizedBox(height: 10),
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppTheme.cyanLight,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.water_drop_rounded,
                          size: 11, color: AppTheme.cyan),
                      const SizedBox(width: 4),
                      Text(
                        sample.sampleType,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.cyan,
                        ),
                      ),
                    ],
                  ),
                ),
                if (sample.tubeType != null && sample.tubeType!.isNotEmpty) ...[
                  const SizedBox(width: 6),
                  Flexible(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppTheme.purpleLight,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        sample.tubeType!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.purple,
                        ),
                      ),
                    ),
                  ),
                ],
                const Spacer(),
                if (sample.status == LabSampleStatus.pendingCollection &&
                    onCollect != null)
                  ElevatedButton(
                    onPressed: onCollect,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 4),
                      minimumSize: const Size(0, 30),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    child: const Text(
                      'Collect Sample',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  ),
                if (sample.status == LabSampleStatus.collected &&
                    onReceive != null)
                  ElevatedButton(
                    onPressed: onReceive,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.cyan,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 4),
                      minimumSize: const Size(0, 30),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    child: const Text(
                      'Receive in Lab',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

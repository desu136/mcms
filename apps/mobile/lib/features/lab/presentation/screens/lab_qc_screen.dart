import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';

class LabQcScreen extends ConsumerStatefulWidget {
  const LabQcScreen({super.key});

  @override
  ConsumerState<LabQcScreen> createState() => _LabQcScreenState();
}

class _LabQcScreenState extends ConsumerState<LabQcScreen> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final qcLogs = ref.watch(labQcProvider);
    final inventory = ref.watch(labInventoryProvider);

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Analyzer QC & Bench Inventory',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppTheme.textPrimary,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_circle_outline_rounded,
                color: AppTheme.primary),
            onPressed: () {
              if (_tabIndex == 0) {
                _showAddQcSheet(context);
              } else {
                _showAddInventorySheet(context);
              }
            },
          ),
        ],
      ),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Row(
              children: [
                Expanded(
                  child: _SegmentButton(
                    label: 'Analyzer QC (${qcLogs.length})',
                    active: _tabIndex == 0,
                    onTap: () => setState(() => _tabIndex = 0),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _SegmentButton(
                    label: 'Reagents (${inventory.length})',
                    active: _tabIndex == 1,
                    onTap: () => setState(() => _tabIndex = 1),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: _tabIndex == 0
                ? _buildQcList(qcLogs)
                : _buildInventoryList(inventory),
          ),
        ],
      ),
    );
  }

  Widget _buildQcList(List<LabAnalyzerQcItem> logs) {
    if (logs.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.precision_manufacturing_outlined,
                  size: 46, color: AppTheme.textMuted),
              const SizedBox(height: 10),
              const Text(
                'No analyzer calibrations logged yet.',
                style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
              ),
              const SizedBox(height: 12),
              ElevatedButton.icon(
                onPressed: () => _showAddQcSheet(context),
                icon: const Icon(Icons.add_rounded, size: 16),
                label: const Text('Log Calibration'),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: logs.length,
      itemBuilder: (ctx, i) {
        final item = logs[i];
        final st = item.computedStatus;
        final Color stColor = st == 'Calibrated'
            ? AppTheme.success
            : st == 'Due Soon'
                ? AppTheme.warning
                : AppTheme.danger;
        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: const BorderSide(color: AppTheme.border),
          ),
          child: ListTile(
            title: Text(item.instrument,
                style:
                    const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
            subtitle: Text(
              'Lot: ${item.qcLot} • ${item.department}\nCalibrated: ${item.calibratedAt} • Next Due: ${item.nextDueDate}',
              style: const TextStyle(fontSize: 11.5),
            ),
            isThreeLine: true,
            trailing: Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(st,
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: stColor)),
                InkWell(
                  onTap: () =>
                      ref.read(labQcProvider.notifier).removeLog(item.id),
                  child: const Icon(Icons.delete_outline_rounded,
                      size: 18, color: AppTheme.textMuted),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildInventoryList(List<LabInventoryItem> items) {
    if (items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.inventory_2_outlined,
                  size: 46, color: AppTheme.textMuted),
              const SizedBox(height: 10),
              const Text(
                'No bench reagents or consumables logged yet.',
                style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
              ),
              const SizedBox(height: 12),
              ElevatedButton.icon(
                onPressed: () => _showAddInventorySheet(context),
                icon: const Icon(Icons.add_rounded, size: 16),
                label: const Text('Add Reagent / Supply'),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      itemBuilder: (ctx, i) {
        final item = items[i];
        return Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: item.isLowStock || item.isExpiringSoon
                  ? const Color(0xFFFDE68A)
                  : AppTheme.border,
            ),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.name,
                        style: const TextStyle(
                            fontSize: 14, fontWeight: FontWeight.w700)),
                    Text(
                      '${item.category} • Lot ${item.lotNumber} • Exp: ${item.expiryDate.isNotEmpty ? item.expiryDate : '—'}',
                      style: const TextStyle(
                          fontSize: 11.5, color: AppTheme.textSecondary),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Stock: ${item.currentStock} ${item.unit} (Min: ${item.minimumThreshold})',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: item.isLowStock
                            ? AppTheme.danger
                            : AppTheme.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(Icons.remove_circle_outline_rounded),
                onPressed: () => ref
                    .read(labInventoryProvider.notifier)
                    .adjustStock(item.id, -1),
              ),
              IconButton(
                icon: const Icon(Icons.add_circle_outline_rounded,
                    color: AppTheme.primary),
                onPressed: () => ref
                    .read(labInventoryProvider.notifier)
                    .adjustStock(item.id, 1),
              ),
            ],
          ),
        );
      },
    );
  }

  void _showAddQcSheet(BuildContext context) {
    final instCtrl = TextEditingController();
    final deptCtrl = TextEditingController(text: 'Hematology');
    final lotCtrl = TextEditingController();
    final nextDueCtrl = TextEditingController(
      text: DateTime.now()
          .add(const Duration(days: 30))
          .toIso8601String()
          .split('T')
          .first,
    );

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Log Analyzer QC Calibration',
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                const SizedBox(height: 12),
                TextField(
                  controller: instCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Analyzer / Instrument *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: deptCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Department',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: lotCtrl,
                  decoration: const InputDecoration(
                    labelText: 'QC Control Lot # *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: nextDueCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Next Due Date (YYYY-MM-DD)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 14),
                ElevatedButton(
                  onPressed: () {
                    if (instCtrl.text.trim().isEmpty ||
                        lotCtrl.text.trim().isEmpty) {
                      return;
                    }
                    ref.read(labQcProvider.notifier).addLog(LabAnalyzerQcItem(
                          id: 'qc-${DateTime.now().millisecondsSinceEpoch}',
                          instrument: instCtrl.text.trim(),
                          department: deptCtrl.text.trim(),
                          qcLot: lotCtrl.text.trim(),
                          calibratedAt:
                              DateTime.now().toIso8601String().split('T').first,
                          nextDueDate: nextDueCtrl.text.trim(),
                        ));
                    Navigator.pop(ctx);
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                  child: const Text('Save QC Entry'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showAddInventorySheet(BuildContext context) {
    final nameCtrl = TextEditingController();
    final lotCtrl = TextEditingController();
    final stockCtrl = TextEditingController(text: '10');
    final minCtrl = TextEditingController(text: '3');
    final unitCtrl = TextEditingController(text: 'boxes');
    final expCtrl = TextEditingController();

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Add Bench Reagent / Supply',
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                const SizedBox(height: 12),
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Reagent / Supply Name *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: lotCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Lot / Batch Number',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: stockCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Stock Qty',
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: minCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Min Threshold',
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: unitCtrl,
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
                  controller: expCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Expiry Date (YYYY-MM-DD)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 14),
                ElevatedButton(
                  onPressed: () {
                    if (nameCtrl.text.trim().isEmpty) return;
                    ref
                        .read(labInventoryProvider.notifier)
                        .addItem(LabInventoryItem(
                          id: 'inv-${DateTime.now().millisecondsSinceEpoch}',
                          name: nameCtrl.text.trim(),
                          category: 'Reagent',
                          lotNumber: lotCtrl.text.trim().isNotEmpty
                              ? lotCtrl.text.trim()
                              : 'LOT-01',
                          currentStock: int.tryParse(stockCtrl.text) ?? 10,
                          minimumThreshold: int.tryParse(minCtrl.text) ?? 3,
                          unit: unitCtrl.text.trim().isNotEmpty
                              ? unitCtrl.text.trim()
                              : 'units',
                          expiryDate: expCtrl.text.trim(),
                        ));
                    Navigator.pop(ctx);
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                  child: const Text('Save Inventory Item'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SegmentButton extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;

  const _SegmentButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 9),
        decoration: BoxDecoration(
          color: active ? AppTheme.primary : AppTheme.surfaceMuted,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: active ? FontWeight.w800 : FontWeight.w600,
              color: active ? Colors.white : AppTheme.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

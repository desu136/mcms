import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_sample_card.dart';
import '../widgets/lab_sheets.dart';

class LabSamplesScreen extends ConsumerStatefulWidget {
  const LabSamplesScreen({super.key});

  @override
  ConsumerState<LabSamplesScreen> createState() => _LabSamplesScreenState();
}

class _LabSamplesScreenState extends ConsumerState<LabSamplesScreen> {
  String _searchQuery = '';
  String _statusFilter = 'All';
  final TextEditingController _searchCtrl = TextEditingController();

  static const _tabs = ['All', 'Pending Draw', 'Collected', 'In Lab', 'Processed'];

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final labState = ref.watch(labProvider);
    final samples = labState.samples;

    final filteredSamples = samples.where((s) {
      if (_statusFilter == 'Pending Draw' &&
          s.status != LabSampleStatus.pendingCollection) {
        return false;
      }
      if (_statusFilter == 'Collected' && s.status != LabSampleStatus.collected) {
        return false;
      }
      if (_statusFilter == 'In Lab' &&
          s.status != LabSampleStatus.receivedInLab) {
        return false;
      }
      if (_statusFilter == 'Processed' && s.status != LabSampleStatus.processed) {
        return false;
      }

      if (_searchQuery.trim().isNotEmpty) {
        final q = _searchQuery.toLowerCase();
        return s.patientName.toLowerCase().contains(q) ||
            s.patientPid.toLowerCase().contains(q) ||
            s.sampleId.toLowerCase().contains(q) ||
            s.orderNumber.toLowerCase().contains(q) ||
            s.testName.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Specimen Collection & Bench Receipt',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            color: AppTheme.textPrimary,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.qr_code_scanner_rounded,
                color: AppTheme.primary),
            onPressed: () => showBarcodeLookupSheet(context),
            tooltip: 'Barcode / Order Lookup',
          ),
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
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              children: [
                GestureDetector(
                  onTap: () => showBarcodeLookupSheet(context),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFF06B6D4), Color(0xFF1E6BFF)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(16),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF1E6BFF).withValues(alpha: 0.25),
                          blurRadius: 10,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(Icons.qr_code_scanner_rounded,
                              color: Colors.white, size: 26),
                        ),
                        const SizedBox(width: 14),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Quick Specimen Accessioning',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14.5,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Tap to lookup Sample ID / Order # & mark IN_LAB',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontSize: 11.5,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right_rounded,
                            color: Colors.white),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _searchCtrl,
                  onChanged: (v) => setState(() => _searchQuery = v),
                  decoration: InputDecoration(
                    hintText: 'Search sample ID, patient, PID, test...',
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
                    itemBuilder: (ctx, i) {
                      final tab = _tabs[i];
                      final selected = _statusFilter == tab;
                      return GestureDetector(
                        onTap: () => setState(() => _statusFilter = tab),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: selected
                                ? AppTheme.primary
                                : AppTheme.surfaceMuted,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Text(
                            tab,
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight:
                                  selected ? FontWeight.w800 : FontWeight.w600,
                              color: selected
                                  ? Colors.white
                                  : AppTheme.textSecondary,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(labProvider.notifier).loadFromApi(),
              child: filteredSamples.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 80),
                        Center(
                          child: Icon(Icons.water_drop_outlined,
                              size: 46, color: AppTheme.textMuted),
                        ),
                        SizedBox(height: 10),
                        Center(
                          child: Text(
                            'No specimens match this status filter.',
                            style: TextStyle(
                                color: AppTheme.textMuted, fontSize: 13),
                          ),
                        ),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: filteredSamples.length,
                      itemBuilder: (context, idx) {
                        final sample = filteredSamples[idx];
                        final parentOrder = labState.orders.firstWhere(
                          (o) => o.id == sample.orderId,
                          orElse: () => labState.orders.first,
                        );
                        return LabSampleCard(
                          sample: sample,
                          onTap: () =>
                              showLabOrderDetailSheet(context, parentOrder),
                          onCollect: sample.id.isNotEmpty
                              ? () => showCollectSampleSheet(
                                  context, parentOrder, sample)
                              : null,
                          onReceive: sample.id.isNotEmpty
                              ? () => showReceiveSampleSheet(
                                  context, parentOrder, sample)
                              : null,
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

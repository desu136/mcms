import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/storage/sqlite_database.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_app_bar.dart';
import '../widgets/lab_kpi_card.dart';
import '../widgets/active_stat_specimen_card.dart';
import '../widgets/lab_order_card.dart';
import '../widgets/lab_quick_action_button.dart';
import '../widgets/lab_sheets.dart';
import 'lab_tests_screen.dart';
import 'lab_samples_screen.dart';
import 'lab_results_screen.dart';
import 'lab_more_screen.dart';
import 'lab_patients_screen.dart';
import 'lab_profile_screen.dart';
import 'lab_qc_screen.dart';

class LabDashboardScreen extends ConsumerStatefulWidget {
  final MobileDatabaseService dbService;

  const LabDashboardScreen({super.key, required this.dbService});

  @override
  ConsumerState<LabDashboardScreen> createState() => _LabDashboardScreenState();
}

class _LabDashboardScreenState extends ConsumerState<LabDashboardScreen> {
  int _currentTabIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(labProvider.notifier).loadFromApi();
    });
  }

  void _onSelectTab(int index) {
    setState(() => _currentTabIndex = index);
  }

  @override
  Widget build(BuildContext context) {
    final tech = ref.watch(labProfileProvider);
    final labState = ref.watch(labProvider);
    final kpis = labState.kpis;

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: _currentTabIndex == 0
          ? LabAppBar(
              userName: tech.name,
              department: tech.department,
              notificationCount: tech.unreadNotifications,
              isOnline: !labState.isUsingCachedData && labState.error == null,
              onAvatarTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const LabProfileScreen(),
                  ),
                );
              },
              onNotificationsTap: () => _showNotificationsSheet(context, labState),
            )
          : null,
      body: IndexedStack(
        index: _currentTabIndex,
        children: [
          _LabHomeBody(
            onNavigateTab: _onSelectTab,
            dbService: widget.dbService,
          ),
          LabTestsScreen(onNavigateTab: _onSelectTab),
          const LabSamplesScreen(),
          const LabResultsScreen(),
          LabMoreScreen(dbService: widget.dbService),
        ],
      ),
      bottomNavigationBar: _buildBottomNav(
        pendingCount: kpis.pendingDraw + kpis.collectedWaitingBench,
        verifyCount: kpis.awaitingVerification,
      ),
    );
  }

  Widget _buildBottomNav({required int pendingCount, required int verifyCount}) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        border: const Border(
          top: BorderSide(color: Color(0xFFE2E8F0), width: 1),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, -3),
          ),
        ],
      ),
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
          child: Row(
            children: [
              _NavItem(
                icon: Icons.dashboard_rounded,
                label: 'Dashboard',
                isActive: _currentTabIndex == 0,
                onTap: () => _onSelectTab(0),
              ),
              _NavItem(
                icon: Icons.biotech_rounded,
                label: 'Tests',
                isActive: _currentTabIndex == 1,
                badgeCount: pendingCount,
                onTap: () => _onSelectTab(1),
              ),
              _NavItem(
                icon: Icons.water_drop_rounded,
                label: 'Samples',
                isActive: _currentTabIndex == 2,
                onTap: () => _onSelectTab(2),
              ),
              _NavItem(
                icon: Icons.fact_check_rounded,
                label: 'Results',
                isActive: _currentTabIndex == 3,
                badgeCount: verifyCount,
                onTap: () => _onSelectTab(3),
              ),
              _NavItem(
                icon: Icons.grid_view_rounded,
                label: 'More',
                isActive: _currentTabIndex == 4,
                onTap: () => _onSelectTab(4),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showNotificationsSheet(BuildContext context, LabState labState) {
    final alerts = labState.abnormalAlerts;
    final statPending = labState.orders
        .where((o) =>
            (o.priority == LabPriority.stat ||
                o.priority == LabPriority.urgent) &&
            o.status != LabOrderStatus.verified &&
            o.status != LabOrderStatus.cancelled)
        .toList();

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Container(
        padding: const EdgeInsets.all(20),
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.7,
        ),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'Live Laboratory Alerts',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppTheme.textPrimary,
              ),
            ),
            const SizedBox(height: 12),
            if (alerts.isEmpty && statPending.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Center(
                  child: Text(
                    'All abnormal findings and urgent orders are up to date.',
                    style: TextStyle(color: AppTheme.textMuted, fontSize: 13),
                  ),
                ),
              )
            else
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    ...alerts.map((a) => ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: const CircleAvatar(
                            backgroundColor: Color(0xFFFFF1F2),
                            child: Icon(Icons.warning_amber_rounded,
                                color: AppTheme.danger, size: 18),
                          ),
                          title: Text(
                            '${a.patientName} • ${a.parameter}: ${a.value}',
                            style: const TextStyle(
                                fontSize: 13, fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            '${a.orderNumber} • Ref: ${a.referenceRange}',
                            style: const TextStyle(fontSize: 11),
                          ),
                          onTap: () {
                            Navigator.pop(ctx);
                            final ord = labState.orders.firstWhere(
                              (o) => o.id == a.orderId,
                              orElse: () => labState.orders.first,
                            );
                            showLabOrderDetailSheet(context, ord);
                          },
                        )),
                    ...statPending.map((o) => ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: const CircleAvatar(
                            backgroundColor: Color(0xFFFEF3C7),
                            child: Icon(Icons.bolt_rounded,
                                color: AppTheme.warning, size: 18),
                          ),
                          title: Text(
                            '${o.priority.name.toUpperCase()}: ${o.primaryTestName}',
                            style: const TextStyle(
                                fontSize: 13, fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            '${o.patientName} • ${o.rawStatus}',
                            style: const TextStyle(fontSize: 11),
                          ),
                          onTap: () {
                            Navigator.pop(ctx);
                            showLabOrderDetailSheet(context, o);
                          },
                        )),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _LabHomeBody extends ConsumerWidget {
  final void Function(int) onNavigateTab;
  final MobileDatabaseService dbService;

  const _LabHomeBody({
    required this.onNavigateTab,
    required this.dbService,
  });

  String _todayLabel() {
    final now = DateTime.now();
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    return '${months[now.month - 1]} ${now.day}, ${now.year}';
  }

  String _weekdayLabel() {
    const days = [
      'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
    ];
    return days[DateTime.now().weekday - 1];
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tech = ref.watch(labProfileProvider);
    final labState = ref.watch(labProvider);
    final kpis = labState.kpis;
    final orders = labState.orders;
    final panicAlerts = labState.abnormalAlerts;

    final activeUrgent = orders
        .where((o) =>
            o.status != LabOrderStatus.verified &&
            o.status != LabOrderStatus.cancelled &&
            (o.priority == LabPriority.stat || o.priority == LabPriority.urgent))
        .toList();

    final recentActive = orders
        .where((o) => o.status != LabOrderStatus.cancelled)
        .take(5)
        .toList();

    return RefreshIndicator(
      color: const Color(0xFF06B6D4),
      backgroundColor: Colors.white,
      onRefresh: () => ref.read(labProvider.notifier).loadFromApi(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        children: [
          // Welcome & Live Date Header
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Welcome Back, ${tech.name}',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.textPrimary,
                        letterSpacing: -0.3,
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      labState.isUsingCachedData
                          ? 'Showing locally cached requisitions (pull to refresh).'
                          : 'Live laboratory queue, accessioning, and verification.',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w500,
                        color: Color(0xFF64748B),
                        height: 1.25,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.calendar_month_outlined,
                        color: Color(0xFF06B6D4), size: 16),
                    const SizedBox(width: 6),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _todayLabel(),
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                        Text(
                          _weekdayLabel(),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w500,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),

          if (labState.error != null) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFFECDD3)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.error_outline_rounded,
                      color: AppTheme.danger, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      labState.error!,
                      style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF991B1B),
                          fontWeight: FontWeight.w600),
                    ),
                  ),
                  TextButton(
                    onPressed: () => ref.read(labProvider.notifier).loadFromApi(),
                    child: const Text('Retry'),
                  ),
                ],
              ),
            ),
          ],

          if (labState.isLoading && orders.isEmpty) ...[
            const SizedBox(height: 32),
            const Center(
              child: CircularProgressIndicator(color: AppTheme.primary),
            ),
            const SizedBox(height: 12),
            const Center(
              child: Text(
                'Syncing laboratory orders...',
                style: TextStyle(fontSize: 12, color: AppTheme.textMuted),
              ),
            ),
          ] else ...[
            const SizedBox(height: 16),

            // 2x2 Live KPI Grid
            Row(
              children: [
                Expanded(
                  child: LabKpiCard(
                    title: 'Active Orders',
                    value: '${kpis.totalOrders}',
                    valueColor: const Color(0xFF1E6BFF),
                    icon: Icons.biotech_rounded,
                    iconColor: const Color(0xFF1E6BFF),
                    iconBg: const Color(0xFFEFF6FF),
                    trendValue: '${kpis.statCount} STAT',
                    subtitle: '${kpis.totalOrders} live orders',
                    onTap: () => onNavigateTab(1),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: LabKpiCard(
                    title: 'Pending / Bench',
                    value: '${kpis.pendingDraw + kpis.collectedWaitingBench}',
                    valueColor: const Color(0xFFF59E0B),
                    icon: Icons.hourglass_top_rounded,
                    iconColor: const Color(0xFFD97706),
                    iconBg: const Color(0xFFFEF3C7),
                    trendValue: '${kpis.inLabCount} bench',
                    subtitle: '${kpis.pendingDraw} draw • ${kpis.collectedWaitingBench} rec',
                    onTap: () => onNavigateTab(2),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: LabKpiCard(
                    title: 'Pending Verify',
                    value: '${kpis.awaitingVerification}',
                    valueColor: const Color(0xFF7C3AED),
                    icon: Icons.pending_actions_rounded,
                    iconColor: const Color(0xFF7C3AED),
                    iconBg: const Color(0xFFF5F3FF),
                    trendValue: '${kpis.abnormalCount} abn',
                    isTrendPositive: kpis.abnormalCount == 0,
                    subtitle: 'Awaiting sign-off',
                    onTap: () => onNavigateTab(3),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: LabKpiCard(
                    title: 'Verified Results',
                    value: '${kpis.verifiedResults}',
                    valueColor: const Color(0xFF10B981),
                    icon: Icons.fact_check_rounded,
                    iconColor: const Color(0xFF059669),
                    iconBg: const Color(0xFFECFDF5),
                    trendValue: 'Released',
                    subtitle: 'Visible to doctors',
                    onTap: () => onNavigateTab(3),
                  ),
                ),
              ],
            ),

            if (panicAlerts.isNotEmpty) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFFECDD3), width: 1.2),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.warning_amber_rounded,
                                color: AppTheme.danger, size: 18),
                            const SizedBox(width: 6),
                            Text(
                              'Abnormal Results (${panicAlerts.length})',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF991B1B),
                              ),
                            ),
                          ],
                        ),
                        GestureDetector(
                          onTap: () => onNavigateTab(3),
                          child: const Text(
                            'Review All',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.danger,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ...panicAlerts.take(2).map((a) => Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            '• ${a.patientName}: ${a.parameter} = ${a.value} (${a.orderNumber})',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF7F1D1D),
                            ),
                          ),
                        )),
                  ],
                ),
              ),
            ],

            if (activeUrgent.isNotEmpty) ...[
              const SizedBox(height: 16),
              ActiveStatSpecimenCard(
                order: activeUrgent.first,
                onViewDetails: () =>
                    showLabOrderDetailSheet(context, activeUrgent.first),
                onPrimaryAction: () =>
                    _runQuickOrderAction(context, ref, activeUrgent.first),
              ),
            ],

            const SizedBox(height: 18),
            const Text(
              'Quick Laboratory Actions',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
                color: AppTheme.textPrimary,
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: LabQuickActionButton(
                    icon: Icons.qr_code_scanner_rounded,
                    label: 'Receive Sample',
                    iconColor: const Color(0xFF06B6D4),
                    iconBgColor: const Color(0xFFECFEFF),
                    onTap: () => showBarcodeLookupSheet(context),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: LabQuickActionButton(
                    icon: Icons.edit_note_rounded,
                    label: 'Enter Result',
                    iconColor: const Color(0xFF1E6BFF),
                    iconBgColor: const Color(0xFFEFF6FF),
                    onTap: () => onNavigateTab(3),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: LabQuickActionButton(
                    icon: Icons.person_search_rounded,
                    label: 'Patient Lookup',
                    iconColor: const Color(0xFF8B5CF6),
                    iconBgColor: const Color(0xFFF5F3FF),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const LabPatientsScreen(),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: LabQuickActionButton(
                    icon: Icons.precision_manufacturing_rounded,
                    label: 'Analyzer QC',
                    iconColor: const Color(0xFF10B981),
                    iconBgColor: const Color(0xFFECFDF5),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const LabQcScreen(),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),

            const SizedBox(height: 18),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Active Requisition Queue',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                  ),
                ),
                GestureDetector(
                  onTap: () => onNavigateTab(1),
                  child: const Text(
                    'View All →',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.primary,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (recentActive.isEmpty)
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.border),
                ),
                child: const Center(
                  child: Text(
                    'No active laboratory requisitions.',
                    style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
                  ),
                ),
              )
            else
              ...recentActive.map((order) => LabOrderCard(
                    order: order,
                    onTap: () => showLabOrderDetailSheet(context, order),
                    onAction: () => _runQuickOrderAction(context, ref, order),
                  )),
          ],
        ],
      ),
    );
  }

  void _runQuickOrderAction(
    BuildContext context,
    WidgetRef ref,
    LabTestOrder order,
  ) {
    final sample = order.samples.isNotEmpty ? order.samples.first : null;
    switch (order.status) {
      case LabOrderStatus.pending:
        if (sample != null) {
          showCollectSampleSheet(context, order, sample);
        } else {
          showLabOrderDetailSheet(context, order);
        }
        break;
      case LabOrderStatus.collected:
        if (sample != null) {
          showReceiveSampleSheet(context, order, sample);
        } else {
          showLabOrderDetailSheet(context, order);
        }
        break;
      case LabOrderStatus.inLab:
        showRecordOrEditResultSheet(context, order);
        break;
      case LabOrderStatus.resulted:
      case LabOrderStatus.verified:
      case LabOrderStatus.cancelled:
        showLabOrderDetailSheet(context, order);
        break;
    }
  }
}

class _NavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool isActive;
  final int badgeCount;
  final VoidCallback onTap;

  const _NavItem({
    required this.icon,
    required this.label,
    required this.isActive,
    this.badgeCount = 0,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = isActive ? const Color(0xFF06B6D4) : const Color(0xFF94A3B8);
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Icon(icon, color: color, size: 22),
                if (badgeCount > 0)
                  Positioned(
                    right: -8,
                    top: -4,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 5, vertical: 1),
                      decoration: BoxDecoration(
                        color: AppTheme.danger,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        badgeCount > 99 ? '99+' : '$badgeCount',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 9,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 3),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: isActive ? FontWeight.w800 : FontWeight.w600,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

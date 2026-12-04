import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/api/api_client.dart';
import '../../../../core/auth/auth_provider.dart';
import '../../../../core/storage/sqlite_database.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_repository.dart';
import 'lab_messages_screen.dart';
import 'lab_patients_screen.dart';
import 'lab_profile_screen.dart';
import 'lab_qc_screen.dart';

class LabMoreScreen extends ConsumerStatefulWidget {
  final MobileDatabaseService dbService;

  const LabMoreScreen({super.key, required this.dbService});

  @override
  ConsumerState<LabMoreScreen> createState() => _LabMoreScreenState();
}

class _LabMoreScreenState extends ConsumerState<LabMoreScreen> {
  int _pendingSyncOps = 0;
  bool _syncing = false;

  @override
  void initState() {
    super.initState();
    _refreshSyncCount();
  }

  Future<void> _refreshSyncCount() async {
    try {
      final count = await widget.dbService.getPendingQueueCount();
      if (mounted) setState(() => _pendingSyncOps = count);
    } catch (_) {}
  }

  Future<void> _triggerSync() async {
    setState(() => _syncing = true);
    try {
      await ref.read(apiClientProvider).checkHealth();
      await ref.read(labProvider.notifier).loadFromApi();
      await _refreshSyncCount();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Synchronized laboratory orders with central server.'),
            backgroundColor: AppTheme.success,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
                'Sync check failed: ${e.toString().replaceFirst('Exception: ', '')}'),
            backgroundColor: AppTheme.danger,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tech = ref.watch(labProfileProvider);
    final labState = ref.watch(labProvider);
    final inventory = ref.watch(labInventoryProvider);
    final lowStockCount =
        inventory.where((i) => i.isLowStock || i.isExpiringSoon).length;

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Laboratory Hub & Controls',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: Color(0xFF0F172A),
          ),
        ),
        elevation: 0,
        backgroundColor: Colors.white,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: AppTheme.border, height: 1),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            // Authenticated Technician Profile Card
            InkWell(
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const LabProfileScreen(),
                  ),
                );
              },
              borderRadius: BorderRadius.circular(16),
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF06B6D4), Color(0xFF1E6BFF)],
                        ),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: const Center(
                        child: Icon(Icons.science_rounded,
                            color: Colors.white, size: 28),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            tech.name,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${tech.role} • ${tech.department}',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppTheme.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right_rounded,
                        color: AppTheme.textMuted),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 14),

            // SQLite Offline Sync Card
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.border),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFECFDF5),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.sync_rounded,
                        color: AppTheme.success, size: 22),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          labState.isUsingCachedData
                              ? 'Offline Cache Mode'
                              : 'Server Synchronized',
                          style: const TextStyle(
                              fontSize: 13.5, fontWeight: FontWeight.w800),
                        ),
                        Text(
                          'Pending SQLite ops: $_pendingSyncOps • Orders cached: ${labState.orders.length}',
                          style: const TextStyle(
                              fontSize: 11.5, color: AppTheme.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton(
                    onPressed: _syncing ? null : _triggerSync,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 8),
                      minimumSize: const Size(0, 32),
                    ),
                    child: Text(_syncing ? 'Syncing...' : 'Sync Now',
                        style: const TextStyle(
                            fontSize: 11.5, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // Hub Menu Items
            _MenuTile(
              icon: Icons.person_search_rounded,
              color: const Color(0xFF8B5CF6),
              title: 'Patient Lab Lookup',
              subtitle:
                  'Search patients, blood groups, allergies & diagnostic history',
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                    builder: (_) => const LabPatientsScreen()),
              ),
            ),
            _MenuTile(
              icon: Icons.chat_bubble_outline_rounded,
              color: const Color(0xFF1E6BFF),
              title: 'Clinical Notes & Shift Handover',
              subtitle:
                  'Ordering physician threads & local bench shift logs',
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                    builder: (_) => const LabMessagesScreen()),
              ),
            ),
            _MenuTile(
              icon: Icons.precision_manufacturing_rounded,
              color: const Color(0xFF06B6D4),
              title: 'Analyzer QC & Reagent Inventory',
              subtitle: lowStockCount > 0
                  ? '$lowStockCount reagent/expiry alert(s)'
                  : 'Log calibrations & manage bench consumables',
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const LabQcScreen()),
              ),
            ),
            _MenuTile(
              icon: Icons.verified_user_outlined,
              color: const Color(0xFF10B981),
              title: 'My Profile, Roles & Activity',
              subtitle: tech.email.isNotEmpty ? tech.email : tech.role,
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                    builder: (_) => const LabProfileScreen()),
              ),
            ),

            const SizedBox(height: 16),

            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () async {
                  await ref.read(authProvider.notifier).logout();
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.danger,
                  side: const BorderSide(color: Color(0xFFFECDD3)),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14)),
                ),
                icon: const Icon(Icons.logout_rounded, size: 18),
                label: const Text('Sign Out of Workstation',
                    style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _MenuTile({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.border),
      ),
      child: ListTile(
        onTap: onTap,
        leading: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Icon(icon, color: color, size: 22),
        ),
        title: Text(
          title,
          style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppTheme.textPrimary),
        ),
        subtitle: Text(
          subtitle,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style:
              const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
        ),
        trailing:
            const Icon(Icons.chevron_right_rounded, color: AppTheme.textMuted),
      ),
    );
  }
}

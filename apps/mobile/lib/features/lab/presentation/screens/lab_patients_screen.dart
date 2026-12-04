import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_sheets.dart';

class LabPatientsScreen extends ConsumerStatefulWidget {
  const LabPatientsScreen({super.key});

  @override
  ConsumerState<LabPatientsScreen> createState() => _LabPatientsScreenState();
}

class _LabPatientsScreenState extends ConsumerState<LabPatientsScreen> {
  String _searchQuery = '';
  String? _selectedPatientId;
  final _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final labState = ref.watch(labProvider);
    final patients = labState.patients;
    final orders = labState.orders;

    final filtered = patients.where((p) {
      if (_searchQuery.trim().isEmpty) return true;
      final q = _searchQuery.toLowerCase();
      return p.fullName.toLowerCase().contains(q) ||
          p.pid.toLowerCase().contains(q) ||
          (p.phoneNumber ?? '').toLowerCase().contains(q);
    }).toList();

    final selectedPatient = filtered.isEmpty
        ? null
        : filtered.firstWhere(
            (p) => p.id == _selectedPatientId,
            orElse: () => filtered.first,
          );

    final patientOrders = selectedPatient == null
        ? const <LabTestOrder>[]
        : orders
            .where((o) =>
                o.patientId == selectedPatient.id ||
                o.patientPid == selectedPatient.pid)
            .toList();

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Patient Lab Lookup',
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
                    hintText: 'Search patient by name, PID, or phone...',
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
                if (filtered.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 36,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: filtered.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (ctx, i) {
                        final p = filtered[i];
                        final active = selectedPatient?.id == p.id;
                        return GestureDetector(
                          onTap: () =>
                              setState(() => _selectedPatientId = p.id),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 7),
                            decoration: BoxDecoration(
                              color: active
                                  ? AppTheme.primary
                                  : AppTheme.surfaceMuted,
                              borderRadius: BorderRadius.circular(18),
                            ),
                            child: Text(
                              '${p.fullName} (${p.pid})',
                              style: TextStyle(
                                fontSize: 11.5,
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
                ],
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(labProvider.notifier).loadFromApi(),
              child: selectedPatient == null
                  ? ListView(
                      children: const [
                        SizedBox(height: 90),
                        Center(
                          child: Icon(Icons.person_search_outlined,
                              size: 46, color: AppTheme.textMuted),
                        ),
                        SizedBox(height: 10),
                        Center(
                          child: Text(
                            'No matching patient records found.',
                            style: TextStyle(
                                color: AppTheme.textMuted, fontSize: 13),
                          ),
                        ),
                      ],
                    )
                  : ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppTheme.border),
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
                                      selectedPatient.fullName,
                                      style: const TextStyle(
                                        fontSize: 17,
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
                                      selectedPatient.pid,
                                      style: const TextStyle(
                                        fontFamily: 'monospace',
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                        color: AppTheme.primary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '${selectedPatient.age != null ? '${selectedPatient.age} yrs' : 'Age N/A'} • ${formatGenderLabel(selectedPatient.gender)} • ${selectedPatient.status}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppTheme.textSecondary,
                                ),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(
                                    child: _ClinicalTile(
                                      label: 'Blood Group',
                                      value: selectedPatient.bloodType ??
                                          'Not recorded',
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: _ClinicalTile(
                                      label: 'Phone',
                                      value: selectedPatient.phoneNumber ??
                                          'Not recorded',
                                    ),
                                  ),
                                ],
                              ),
                              if (selectedPatient.allergies != null &&
                                  selectedPatient.allergies!
                                      .trim()
                                      .isNotEmpty) ...[
                                const SizedBox(height: 10),
                                Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFFFF1F2),
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                        color: const Color(0xFFFECDD3)),
                                  ),
                                  child: Text(
                                    'Allergy Alert: ${selectedPatient.allergies}',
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
                        const SizedBox(height: 16),
                        Text(
                          'Diagnostic Order History (${patientOrders.length})',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 10),
                        if (patientOrders.isEmpty)
                          Container(
                            padding: const EdgeInsets.all(20),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AppTheme.border),
                            ),
                            child: const Center(
                              child: Text(
                                'No laboratory requisitions for this patient yet.',
                                style: TextStyle(
                                    color: AppTheme.textMuted, fontSize: 12.5),
                              ),
                            ),
                          )
                        else
                          ...patientOrders.map((ord) => Card(
                                margin: const EdgeInsets.only(bottom: 10),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14),
                                  side:
                                      const BorderSide(color: AppTheme.border),
                                ),
                                elevation: 0,
                                child: ListTile(
                                  onTap: () =>
                                      showLabOrderDetailSheet(context, ord),
                                  title: Text(
                                    '${ord.orderNumber} • ${ord.primaryTestName}',
                                    style: const TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w700),
                                  ),
                                  subtitle: Text(
                                    '${ord.rawStatus} • ${formatLabDateTime(ord.orderedAt)} • ${ord.results.length} result(s)',
                                    style: const TextStyle(fontSize: 11.5),
                                  ),
                                  trailing: const Icon(
                                      Icons.chevron_right_rounded,
                                      color: AppTheme.textMuted),
                                ),
                              )),
                      ],
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ClinicalTile extends StatelessWidget {
  final String label;
  final String value;

  const _ClinicalTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppTheme.surfaceMuted,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w700,
                color: AppTheme.textMuted),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: AppTheme.textPrimary),
          ),
        ],
      ),
    );
  }
}


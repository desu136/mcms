import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/lab_models.dart';
import '../../data/lab_repository.dart';
import '../widgets/lab_sheets.dart';

const _kMobileLabNotes = 'mcms_mobile_lab_shift_notes_v1';

class _ClinicalThread {
  final String id;
  final String name;
  final String subtitle;
  final bool isPhysician;
  final LabTestOrder? order;

  const _ClinicalThread({
    required this.id,
    required this.name,
    required this.subtitle,
    required this.isPhysician,
    this.order,
  });
}

class LabMessagesScreen extends ConsumerStatefulWidget {
  const LabMessagesScreen({super.key});

  @override
  ConsumerState<LabMessagesScreen> createState() => _LabMessagesScreenState();
}

class _LabMessagesScreenState extends ConsumerState<LabMessagesScreen> {
  _ClinicalThread? _activeThread;
  final _msgController = TextEditingController();
  Map<String, List<Map<String, String>>> _notesByThread = {};

  @override
  void initState() {
    super.initState();
    _loadNotes();
  }

  Future<void> _loadNotes() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kMobileLabNotes);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as Map<String, dynamic>;
        setState(() {
          _notesByThread = decoded.map((k, v) => MapEntry(
                k,
                (v as List<dynamic>)
                    .whereType<Map<String, dynamic>>()
                    .map((m) => m.map((mk, mv) => MapEntry(mk, mv.toString())))
                    .toList(),
              ));
        });
      }
    } catch (_) {}
  }

  Future<void> _saveNote(String threadId, String author, String text) async {
    final now = DateTime.now();
    final timeStr =
        '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final updated = <String, List<Map<String, String>>>{
      ..._notesByThread,
      threadId: <Map<String, String>>[
        ...(_notesByThread[threadId] ?? const <Map<String, String>>[]),
        <String, String>{'author': author, 'text': text, 'time': timeStr},
      ],
    };
    setState(() => _notesByThread = updated);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_kMobileLabNotes, jsonEncode(updated));
    } catch (_) {}
  }

  @override
  void dispose() {
    _msgController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final labState = ref.watch(labProvider);
    final tech = ref.watch(labProfileProvider);

    final threads = <_ClinicalThread>[];
    final seenDocs = <String>{};
    for (final o in labState.orders) {
      final docKey = o.orderingDoctorId ?? o.orderingDoctor;
      if (seenDocs.add(docKey)) {
        threads.add(_ClinicalThread(
          id: 'doc-$docKey',
          name: o.orderingDoctor,
          subtitle: '${o.orderNumber} • ${o.patientName} (${o.primaryTestName})',
          isPhysician: true,
          order: o,
        ));
      }
    }

    if (_activeThread != null) {
      final thread = _activeThread!;
      final notes = _notesByThread[thread.id] ?? [];
      return Scaffold(
        backgroundColor: AppTheme.background,
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_rounded),
            onPressed: () => setState(() => _activeThread = null),
          ),
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(thread.name,
                  style: const TextStyle(
                      fontSize: 15, fontWeight: FontWeight.w800)),
              Text(thread.subtitle,
                  style: const TextStyle(
                      fontSize: 11, color: AppTheme.textSecondary)),
            ],
          ),
          actions: [
            if (thread.order != null)
              IconButton(
                icon: const Icon(Icons.biotech_rounded, color: AppTheme.primary),
                tooltip: 'Open Order Details',
                onPressed: () =>
                    showLabOrderDetailSheet(context, thread.order!),
              ),
          ],
        ),
        body: Column(
          children: [
            Expanded(
              child: notes.isEmpty
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(24),
                        child: Text(
                          'No bench callback or handover notes logged with this physician yet.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                              fontSize: 13, color: AppTheme.textMuted),
                        ),
                      ),
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: notes.length,
                      itemBuilder: (ctx, i) {
                        final n = notes[i];
                        return Align(
                          alignment: Alignment.centerRight,
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppTheme.primary,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Text(
                                  n['text'] ?? '',
                                  style: const TextStyle(
                                      color: Colors.white, fontSize: 13),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  '${n['author']} • ${n['time']}',
                                  style: const TextStyle(
                                      color: Colors.white70, fontSize: 10),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
            ),
            SafeArea(
              top: false,
              child: Container(
                color: Colors.white,
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _msgController,
                        decoration: InputDecoration(
                          hintText: 'Log callback or shift note...',
                          filled: true,
                          fillColor: AppTheme.surfaceMuted,
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 10),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(20),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    CircleAvatar(
                      backgroundColor: AppTheme.primary,
                      child: IconButton(
                        icon: const Icon(Icons.send_rounded,
                            color: Colors.white, size: 18),
                        onPressed: () {
                          final txt = _msgController.text.trim();
                          if (txt.isEmpty) return;
                          _msgController.clear();
                          _saveNote(thread.id, tech.name, txt);
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text(
          'Clinical Contacts & Shift Notes',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppTheme.textPrimary,
          ),
        ),
      ),
      body: threads.isEmpty
          ? const Center(
              child: Text(
                'No active ordering physicians found yet.',
                style: TextStyle(color: AppTheme.textMuted, fontSize: 13),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: threads.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (ctx, i) {
                final t = threads[i];
                final count = (_notesByThread[t.id] ?? []).length;
                return Card(
                  margin: EdgeInsets.zero,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                    side: const BorderSide(color: AppTheme.border),
                  ),
                  child: ListTile(
                    onTap: () => setState(() => _activeThread = t),
                    leading: const CircleAvatar(
                      backgroundColor: AppTheme.primaryLight,
                      child: Icon(Icons.medical_services_rounded,
                          color: AppTheme.primary, size: 20),
                    ),
                    title: Text(
                      t.name,
                      style: const TextStyle(
                          fontWeight: FontWeight.w700, fontSize: 14),
                    ),
                    subtitle: Text(
                      t.subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12),
                    ),
                    trailing: count > 0
                        ? CircleAvatar(
                            radius: 11,
                            backgroundColor: AppTheme.primary,
                            child: Text(
                              '$count',
                              style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800),
                            ),
                          )
                        : const Icon(Icons.chevron_right_rounded,
                            color: AppTheme.textMuted),
                  ),
                );
              },
            ),
    );
  }
}

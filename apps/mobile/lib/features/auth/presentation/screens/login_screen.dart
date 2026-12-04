import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../config/env.dart';
import '../../../../core/auth/auth_provider.dart';

import '../../../../core/storage/sqlite_database.dart';
import '../../../doctor/presentation/screens/doctor_dashboard_screen.dart';
import '../../../receptionist/presentation/screens/receptionist_dashboard_screen.dart';
import '../../../nurse/presentation/screens/nurse_dashboard_screen.dart';
import '../../../clinic_admin/presentation/screens/clinic_admin_dashboard_screen.dart';
import '../../../lab/presentation/screens/lab_dashboard_screen.dart';

class LoginScreen extends ConsumerStatefulWidget {
  final MobileDatabaseService? dbService;

  const LoginScreen({super.key, this.dbService});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _obscurePassword = true;
  bool _isLoading = false;
  bool _showServerConfig = false;
  String? _error;
  final _serverUrlCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    AppEnv.loadSavedApiBaseUrl().then((_) {
      if (mounted) {
        setState(() => _serverUrlCtrl.text = AppEnv.apiBaseUrl);
      }
    });
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      await ref.read(authProvider.notifier).login(
            _emailCtrl.text.trim(),
            _passwordCtrl.text,
          );
      _redirectIfMounted();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _handleQuickLogin(String email, String password) async {
    _emailCtrl.text = email;
    _passwordCtrl.text = password;

    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      await ref.read(authProvider.notifier).login(email, password);
      _redirectIfMounted();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _redirectIfMounted() {
    if (!mounted) return;
    final role = ref.read(authProvider).user?.role.toUpperCase() ?? '';

    // If there is an active navigator route, pushAndRemoveUntil ensures transition
    if (role == 'CLINIC_ADMIN' || role == 'ADMIN') {
      Navigator.of(context).pushAndRemoveUntil<void>(
        MaterialPageRoute<void>(
          builder: (_) => ClinicAdminDashboardScreen(
            dbService: widget.dbService ?? MobileDatabaseService(),
          ),
        ),
        (route) => false,
      );
    } else if (role == 'NURSE' || role == 'HEAD_NURSE') {
      Navigator.of(context).pushAndRemoveUntil<void>(
        MaterialPageRoute<void>(
          builder: (_) => NurseDashboardScreen(
            dbService: widget.dbService ?? MobileDatabaseService(),
          ),
        ),
        (route) => false,
      );
    } else if (role == 'RECEPTIONIST' || role == 'FRONT_DESK') {
      Navigator.of(context).pushAndRemoveUntil<void>(
        MaterialPageRoute<void>(
          builder: (_) => ReceptionistDashboardScreen(
            dbService: widget.dbService ?? MobileDatabaseService(),
          ),
        ),
        (route) => false,
      );
    } else if (role == 'LAB_TECHNICIAN' || role == 'LAB') {
      Navigator.of(context).pushAndRemoveUntil<void>(
        MaterialPageRoute<void>(
          builder: (_) => LabDashboardScreen(
            dbService: widget.dbService ?? MobileDatabaseService(),
          ),
        ),
        (route) => false,
      );
    } else {
      Navigator.of(context).pushAndRemoveUntil<void>(
        MaterialPageRoute<void>(
          builder: (_) => DoctorDashboardScreen(
            dbService: widget.dbService ?? MobileDatabaseService(),
          ),
        ),
        (route) => false,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);
    final displayError = _error ?? authState.error;
    final busy = _isLoading || authState.isSubmitting;

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 40),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Logo
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFF0EA5E9), Color(0xFF38BDF8)],
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                          ),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: const Center(
                          child: Text('🏥', style: TextStyle(fontSize: 26)),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'MCMS',
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFFF8FAFC),
                              letterSpacing: -0.5,
                            ),
                          ),
                          Text(
                            'Mobile Clinical App',
                            style: TextStyle(
                              fontSize: 12,
                              color: Colors.blueGrey.shade400,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),

                  const SizedBox(height: 40),

                  const Text(
                    'Welcome back',
                    style: TextStyle(
                      fontSize: 26,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFFF8FAFC),
                      letterSpacing: -0.5,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Sign in to access patient records',
                    style: TextStyle(
                      fontSize: 14,
                      color: Colors.blueGrey.shade400,
                    ),
                    textAlign: TextAlign.center,
                  ),

                  const SizedBox(height: 36),

                  // Error banner
                  if (displayError != null) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEF4444).withValues(alpha: 0.12),
                        border: Border.all(
                          color: const Color(0xFFEF4444).withValues(alpha: 0.3),
                        ),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.error_outline,
                              color: Color(0xFFFCA5A5), size: 18),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              displayError,
                              style: const TextStyle(
                                color: Color(0xFFFCA5A5),
                                fontSize: 13,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                  ],

                  // Form
                  Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _buildLabel('Email address'),
                        const SizedBox(height: 8),
                        _buildTextField(
                          controller: _emailCtrl,
                          hint: 'you@clinic.com',
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.next,
                          autofillHints: const [AutofillHints.email],
                          prefixIcon: Icons.email_outlined,
                          validator: (v) {
                            if (v == null || v.trim().isEmpty) {
                              return 'Email is required';
                            }
                            if (!v.contains('@')) return 'Enter a valid email';
                            return null;
                          },
                        ),

                        const SizedBox(height: 18),

                        _buildLabel('Password'),
                        const SizedBox(height: 8),
                        _buildTextField(
                          controller: _passwordCtrl,
                          hint: '••••••••',
                          obscureText: _obscurePassword,
                          textInputAction: TextInputAction.done,
                          autofillHints: const [AutofillHints.password],
                          prefixIcon: Icons.lock_outline,
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscurePassword
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              color: Colors.blueGrey.shade500,
                              size: 20,
                            ),
                            onPressed: () =>
                                setState(() => _obscurePassword = !_obscurePassword),
                          ),
                          validator: (v) {
                            if (v == null || v.isEmpty) return 'Password is required';
                            if (v.length < 6) return 'Password is too short';
                            return null;
                          },
                          onFieldSubmitted: (_) => _handleLogin(),
                        ),

                        const SizedBox(height: 28),

                        // Sign-in button
                        SizedBox(
                          height: 50,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: busy
                                  ? null
                                  : const LinearGradient(
                                      colors: [
                                        Color(0xFF0EA5E9),
                                        Color(0xFF38BDF8),
                                      ],
                                      begin: Alignment.centerLeft,
                                      end: Alignment.centerRight,
                                    ),
                              color: busy ? const Color(0xFF1E293B) : null,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: ElevatedButton(
                              onPressed: busy ? null : _handleLogin,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.transparent,
                                shadowColor: Colors.transparent,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              child: busy
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.5,
                                        color: Color(0xFF38BDF8),
                                      ),
                                    )
                                  : const Text(
                                      'Sign in',
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w600,
                                        color: Color(0xFF0F172A),
                                      ),
                                    ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton.icon(
                            onPressed: () => setState(
                                () => _showServerConfig = !_showServerConfig),
                            icon: Icon(
                              Icons.dns_outlined,
                              size: 15,
                              color: Colors.blueGrey.shade400,
                            ),
                            label: Text(
                              _showServerConfig
                                  ? 'Hide Server URL'
                                  : 'Server: ${AppEnv.apiBaseUrl}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 11,
                                color: Colors.blueGrey.shade400,
                              ),
                            ),
                          ),
                        ),
                        if (_showServerConfig) ...[
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFF1E293B),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFF334155)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                TextField(
                                  controller: _serverUrlCtrl,
                                  style: const TextStyle(
                                      color: Color(0xFFF8FAFC), fontSize: 12),
                                    decoration: const InputDecoration(
                                      labelText: 'API Base URL',
                                      labelStyle: TextStyle(
                                          color: Color(0xFF94A3B8), fontSize: 12),
                                      hintText:
                                          'https://mcms-op2b.onrender.com/api/v1',
                                      border: OutlineInputBorder(),
                                      isDense: true,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 8,
                                    children: [
                                      ActionChip(
                                        label: const Text('Cloud (Render)',
                                            style: TextStyle(fontSize: 11)),
                                        onPressed: () => setState(() =>
                                            _serverUrlCtrl.text =
                                                'https://mcms-op2b.onrender.com/api/v1'),
                                      ),
                                      ActionChip(
                                        label: const Text('USB (127.0.0.1)',
                                            style: TextStyle(fontSize: 11)),
                                        onPressed: () => setState(() =>
                                            _serverUrlCtrl.text =
                                                'http://127.0.0.1:3001/api/v1'),
                                      ),
                                      ActionChip(
                                        label: const Text('Wi-Fi (192.168.137.138)',
                                            style: TextStyle(fontSize: 11)),
                                        onPressed: () => setState(() =>
                                            _serverUrlCtrl.text =
                                                'http://192.168.137.138:3001/api/v1'),
                                      ),
                                    ],
                                  ),
                                const SizedBox(height: 8),
                                ElevatedButton(
                                  onPressed: () async {
                                    await AppEnv.setApiBaseUrl(
                                        _serverUrlCtrl.text);
                                    if (!context.mounted) return;
                                    setState(() => _showServerConfig = false);
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text(
                                            'Server URL set to ${AppEnv.apiBaseUrl}'),
                                      ),
                                    );
                                  },
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: const Color(0xFF0EA5E9),
                                    foregroundColor: const Color(0xFF0F172A),
                                  ),
                                  child: const Text('Save Server URL',
                                      style: TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 12)),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 10),
                        ],
                        const SizedBox(height: 18),
                        Row(
                          children: [
                            Expanded(child: Divider(color: Colors.blueGrey.shade800)),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: Text(
                                'QUICK ROLE LOGIN',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 1,
                                  color: Colors.blueGrey.shade400,
                                ),
                              ),
                            ),
                            Expanded(child: Divider(color: Colors.blueGrey.shade800)),
                          ],
                        ),
                        const SizedBox(height: 14),

                        // Quick access to Clinic Admin Dashboard
                        SizedBox(
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed: _isLoading
                                ? null
                                : () => _handleQuickLogin(
                                      'clinic.admin@mcms.local',
                                      'ClinicAdmin@123456',
                                    ),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Color(0xFF8B5CF6), width: 1.5),
                              backgroundColor: const Color(0xFF8B5CF6).withValues(alpha: 0.1),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(Icons.domain_rounded,
                                color: Color(0xFFA78BFA), size: 19),
                            label: const Text(
                              'Clinic Admin (Abebe Kebede)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFFA78BFA),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),

                        // Quick access to Receptionist Dashboard
                        SizedBox(
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed: _isLoading
                                ? null
                                : () => _handleQuickLogin(
                                      'receptionist@mcms.local',
                                      'Reception@123456',
                                    ),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Color(0xFF1E6BFF), width: 1.5),
                              backgroundColor: const Color(0xFF1E6BFF).withValues(alpha: 0.1),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(Icons.badge_outlined,
                                color: Color(0xFF60A5FA), size: 19),
                            label: const Text(
                              'Receptionist (Sarah Receptionist)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF60A5FA),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),

                        // Quick access to Doctor Dashboard
                        SizedBox(
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed: _isLoading
                                ? null
                                : () => _handleQuickLogin(
                                      'doctor@mcms.local',
                                      'Doctor@123456',
                                    ),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Color(0xFF38BDF8), width: 1.5),
                              backgroundColor: const Color(0xFF38BDF8).withValues(alpha: 0.1),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(Icons.medical_services_outlined,
                                color: Color(0xFF38BDF8), size: 19),
                            label: const Text(
                              'Doctor Dashboard (Dr. Fitsum Alemu)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF38BDF8),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),

                        // Quick access to Nurse Dashboard
                        SizedBox(
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed: _isLoading
                                ? null
                                : () => _handleQuickLogin(
                                      'nurse@mcms.local',
                                      'Nurse@123456',
                                    ),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Color(0xFF10B981), width: 1.5),
                              backgroundColor: const Color(0xFF10B981).withValues(alpha: 0.1),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(Icons.health_and_safety_outlined,
                                color: Color(0xFF34D399), size: 19),
                            label: const Text(
                              'Nurse Dashboard (Sister Aster Mulu)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF34D399),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),

                        // Quick access to Lab Technician Dashboard
                        SizedBox(
                          height: 48,
                          child: OutlinedButton.icon(
                            onPressed: _isLoading
                                ? null
                                : () => _handleQuickLogin(
                                      'lab@mcms.local',
                                      'Lab@123456',
                                    ),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Color(0xFF06B6D4), width: 1.5),
                              backgroundColor: const Color(0xFF06B6D4).withValues(alpha: 0.1),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(Icons.science_outlined,
                                color: Color(0xFF22D3EE), size: 19),
                            label: const Text(
                              'Lab Technician (Getachew Tadesse)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF22D3EE),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 24),

                  // Security note
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F172A),
                      border: Border.all(color: const Color(0xFF1E293B)),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 7,
                          height: 7,
                          decoration: const BoxDecoration(
                            color: Color(0xFF4ADE80),
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Text(
                          'Offline-first · SQLite local cache · End-to-end sync',
                          style: TextStyle(
                            fontSize: 11,
                            color: Colors.blueGrey.shade500,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLabel(String text) => Text(
        text,
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w500,
          color: Colors.blueGrey.shade400,
        ),
      );

  Widget _buildTextField({
    required TextEditingController controller,
    required String hint,
    TextInputType? keyboardType,
    TextInputAction? textInputAction,
    Iterable<String>? autofillHints,
    required IconData prefixIcon,
    Widget? suffixIcon,
    bool obscureText = false,
    String? Function(String?)? validator,
    void Function(String)? onFieldSubmitted,
  }) =>
      TextFormField(
        controller: controller,
        obscureText: obscureText,
        keyboardType: keyboardType,
        textInputAction: textInputAction,
        autofillHints: autofillHints,
        validator: validator,
        onFieldSubmitted: onFieldSubmitted,
        style: const TextStyle(color: Color(0xFFF8FAFC), fontSize: 14),
        decoration: InputDecoration(
          hintText: hint,
          hintStyle: TextStyle(color: Colors.blueGrey.shade600, fontSize: 14),
          prefixIcon: Icon(prefixIcon, color: Colors.blueGrey.shade500, size: 18),
          suffixIcon: suffixIcon,
          filled: true,
          fillColor: const Color(0xFF0F172A).withValues(alpha: 0.6),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: Color(0xFF334155)),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: Color(0xFF334155)),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: Color(0xFF38BDF8), width: 1.5),
          ),
          errorBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: Color(0xFFEF4444)),
          ),
          focusedErrorBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: Color(0xFFEF4444), width: 1.5),
          ),
          errorStyle: const TextStyle(color: Color(0xFFFCA5A5), fontSize: 12),
          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        ),
      );
}

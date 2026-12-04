import 'package:shared_preferences/shared_preferences.dart';

/// Environment and API endpoint configuration for MCMS Mobile.
class AppEnv {
  AppEnv._();

  static const String _kApiOverrideKey = 'mcms_mobile_api_base_url';

  static const String _defaultApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://mcms-op2b.onrender.com/api/v1', // for local http://127.0.0.1:3001/api/v1
  );

  static String? _runtimeOverride;

  static String _normalizeApiBaseUrl(String raw) {
    final trimmed = raw.trim().replaceAll(RegExp(r'/+$'), '');
    if (trimmed.isEmpty) return '';
    return trimmed.endsWith('/api/v1') ? trimmed : '$trimmed/api/v1';
  }

  /// Active base API URL pointing to the centralized NestJS API.
  static String get apiBaseUrl {
    final override = _runtimeOverride;
    if (override != null && override.trim().isNotEmpty) {
      return _normalizeApiBaseUrl(override);
    }
    return _normalizeApiBaseUrl(_defaultApiBaseUrl);
  }

  static Future<void> loadSavedApiBaseUrl() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_kApiOverrideKey);
      if (saved != null && saved.trim().isNotEmpty) {
        _runtimeOverride = _normalizeApiBaseUrl(saved);
      }
    } catch (_) {}
  }

  static Future<void> setApiBaseUrl(String url) async {
    final normalized = _normalizeApiBaseUrl(url);
    _runtimeOverride = normalized.isEmpty ? null : normalized;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (normalized.isEmpty) {
        await prefs.remove(_kApiOverrideKey);
      } else {
        await prefs.setString(_kApiOverrideKey, normalized);
      }
    } catch (_) {}
  }

  static const String appVersion = '0.0.1';
  static const String appTitle = 'MCMS Mobile Clinical';
}

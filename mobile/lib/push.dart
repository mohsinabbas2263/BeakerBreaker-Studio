import 'dart:io' show Platform;

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'api/api.dart';

/// FR-09.6: notifications reach the phone through Firebase Cloud Messaging, even
/// while the app is closed. The inbox (NotificationsScreen) stays the record; a push
/// is an extra.
///
/// The Firebase project's values come from the build, so nothing about the project is
/// in the repository and the app runs exactly as before when they are missing:
///
///   flutter run --dart-define=FIREBASE_API_KEY=... --dart-define=FIREBASE_APP_ID=...
///               --dart-define=FIREBASE_SENDER_ID=... --dart-define=FIREBASE_PROJECT_ID=...
///
/// All four are on the Firebase console: Project settings, General, Your apps.
class Push {
  Push._();

  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _senderId = String.fromEnvironment('FIREBASE_SENDER_ID');
  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

  /// Shows a message while the app is open (Android does not show a push then).
  static final messenger = GlobalKey<ScaffoldMessengerState>();

  static bool get configured =>
      _apiKey.isNotEmpty && _appId.isNotEmpty && _senderId.isNotEmpty && _projectId.isNotEmpty;

  static bool _ready = false;

  /// After sign in: asks for permission once, and tells the server this phone's token.
  /// Never throws; a phone that refuses notifications still has the inbox.
  static Future<void> start() async {
    if (!configured || kIsWeb) return;
    try {
      if (!_ready) {
        if (Firebase.apps.isEmpty) {
          await Firebase.initializeApp(
            options: const FirebaseOptions(
              apiKey: _apiKey,
              appId: _appId,
              messagingSenderId: _senderId,
              projectId: _projectId,
            ),
          );
        }
        final settings = await FirebaseMessaging.instance.requestPermission();
        if (settings.authorizationStatus == AuthorizationStatus.denied) return;

        FirebaseMessaging.instance.onTokenRefresh.listen(_register);
        FirebaseMessaging.onMessage.listen((message) {
          final title = message.notification?.title;
          if (title != null && title.isNotEmpty) {
            messenger.currentState?.showSnackBar(SnackBar(content: Text('🔔 $title')));
          }
        });
        _ready = true;
      }

      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _register(token);
    } catch (e) {
      debugPrint('Push notifications not started: $e');
    }
  }

  /// On sign out: this phone's token is withdrawn, so the next student to sign in on
  /// it does not receive the previous student's notifications.
  static Future<void> stop() async {
    if (!_ready) return;
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
  }

  static Future<void> _register(String token) async {
    try {
      await api.post('/push/register', {
        'device_token': token,
        'platform': Platform.isIOS ? 'ios' : 'android',
      });
    } catch (_) {
      // Not signed in any more, or offline: the next sign in registers again.
    }
  }
}

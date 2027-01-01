import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'auth.dart';
import 'push.dart';
import 'screens/first_sign_in.dart';
import 'screens/login_screen.dart';
import 'screens/shell.dart';
import 'theme.dart';

/// Beaker Breakers Studio, the student app for Android and iOS (Chapter 1, "Nature
/// of the End Product"): Game Mode and AR Mode over the same Laravel API as the web
/// portal, so every score is still computed on the server (FR-02.5).
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(ChangeNotifierProvider(create: (_) => Auth()..restore(), child: const BeakerBreakersApp()));
}

class BeakerBreakersApp extends StatelessWidget {
  const BeakerBreakersApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Beaker Breakers Studio',
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: Push.messenger,
      theme: buildTheme(),
      home: Consumer<Auth>(
        builder: (context, auth, _) {
          if (auth.loading) return const Splash();
          if (!auth.signedIn) return const LoginScreen();
          // The first sign-in, in the portal's order: the terms, then the avatar.
          if (auth.mustAcceptTerms) return const AcceptTermsScreen();
          if (auth.mustChooseAvatar) return const ChooseAvatarScreen();
          return const Shell();
        },
      ),
    );
  }
}

class Splash extends StatelessWidget {
  const Splash({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(child: Image.asset('assets/brand/mark.png', width: 72)),
    );
  }
}

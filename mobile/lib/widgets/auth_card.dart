import 'package:flutter/material.dart';

import '../theme.dart';

/// Darker tones than the prototype's pastels, for words and buttons that must be readable
/// (NFR-08). The portal uses the same ones.
const kAction = Color(0xFF0277BD);
const kLink = Color(0xFF0B6AA3);
const kQuiet = Color(0xFF56657A);

/// One white card in the middle of the screen: the pages around signing in.
class AuthCard extends StatelessWidget {
  const AuthCard({super.key, required this.title, required this.children, this.back = false});
  final String title;
  final List<Widget> children;

  /// Shows an app bar with the way back.
  final bool back;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: C.sky,
      appBar: back ? AppBar(backgroundColor: C.sky) : null,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: BBCard(
                padding: const EdgeInsets.all(22),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(title, textAlign: TextAlign.center, style: fredoka(23)),
                  const SizedBox(height: 8),
                  ...children,
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ErrorNote extends StatelessWidget {
  const ErrorNote(this.message, {super.key});
  final String message;

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          margin: const EdgeInsets.only(top: 12),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: C.coral, borderRadius: BorderRadius.circular(14)),
          child: Text(message, style: nunito(14)),
        ),
      );
}

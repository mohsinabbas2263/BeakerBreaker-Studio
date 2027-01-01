import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../auth.dart';
import '../theme.dart';
import '../widgets/auth_card.dart';
import '../widgets/common.dart';
import 'terms_screen.dart';

/// Shown in place of the app until the student agrees to the Terms and Privacy Policy, as
/// on the portal. There is no sign-up to ask on (FR-01.6), so it comes at the first
/// sign-in, and again when the terms change. The server refuses an unticked box.
class AcceptTermsScreen extends StatefulWidget {
  const AcceptTermsScreen({super.key});

  @override
  State<AcceptTermsScreen> createState() => _AcceptTermsScreenState();
}

class _AcceptTermsScreenState extends State<AcceptTermsScreen> {
  bool _ticked = false;
  bool _busy = false;
  String? _error;

  late final _terms = TapGestureRecognizer()..onTap = () => TermsScreen.open(context);
  late final _privacy = TapGestureRecognizer()..onTap = () => TermsScreen.open(context, privacy: true);

  @override
  void dispose() {
    _terms.dispose();
    _privacy.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() { _busy = true; _error = null; });
    try {
      await context.read<Auth>().acceptTerms(_ticked);
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<Auth>();
    final link = nunito(15, color: kLink, weight: FontWeight.w800).copyWith(decoration: TextDecoration.underline);
    return AuthCard(
      title: 'Before you start',
      children: [
        Text('Welcome, ${auth.user?['display_name'] ?? ''}. Please read our terms first.',
            textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
        const SizedBox(height: 16),
        for (final line in const [
          'The camera is used only in lab activities, and only if you allow it. Nothing from it is sent to us.',
          'We keep your account details and your lab progress. We do not sell them.',
          'Do not try the experiments in a real lab without a teacher.',
        ])
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('•  ', style: nunito(15)),
              Expanded(child: Text(line, style: nunito(15, color: kQuiet))),
            ]),
          ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(color: C.sky, borderRadius: BorderRadius.circular(16)),
          padding: const EdgeInsets.fromLTRB(6, 8, 14, 8),
          child: Row(children: [
            Checkbox(
              value: _ticked,
              activeColor: kAction,
              semanticLabel: 'I agree to the Terms of Use and Privacy Policy',
              onChanged: _busy ? null : (v) => setState(() => _ticked = v ?? false),
            ),
            Expanded(
              child: Text.rich(TextSpan(style: nunito(15), children: [
                const TextSpan(text: 'I agree to the '),
                TextSpan(text: 'Terms of Use', style: link, recognizer: _terms),
                const TextSpan(text: ' and '),
                TextSpan(text: 'Privacy Policy', style: link, recognizer: _privacy),
                const TextSpan(text: '.'),
              ])),
            ),
          ]),
        ),
        if (_error != null) ErrorNote(_error!),
        const SizedBox(height: 16),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: kAction),
          onPressed: !_ticked || _busy ? null : _save,
          child: Text(_busy ? 'Saving…' : 'Continue'),
        ),
        TextButton(
          onPressed: _busy ? null : auth.logout,
          child: Text('Sign out', style: nunito(14, color: kQuiet, weight: FontWeight.w800)),
        ),
      ],
    );
  }
}

/// Shown once to a student with no avatar yet, as on the portal: school accounts are made
/// from a list, so nobody has asked the student before.
class ChooseAvatarScreen extends StatefulWidget {
  const ChooseAvatarScreen({super.key});

  @override
  State<ChooseAvatarScreen> createState() => _ChooseAvatarScreenState();
}

class _ChooseAvatarScreenState extends State<ChooseAvatarScreen> {
  static const _names = {'avatar-girl1': 'Girl 1', 'avatar-girl2': 'Girl 2', 'avatar-boy1': 'Boy 1', 'avatar-boy2': 'Boy 2'};

  String? _picked;
  bool _busy = false;
  String? _error;

  Future<void> _save() async {
    setState(() { _busy = true; _error = null; });
    final auth = context.read<Auth>();
    try {
      await api.patch('/profile', {'avatar_key': _picked});
      auth.patchUser({'avatar_key': _picked});
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = context.watch<Auth>().user?['display_name'] ?? '';
    return AuthCard(
      title: 'Choose your avatar',
      children: [
        Text('Welcome, $name. This is how your class sees you, and who guides you in the lab.',
            textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
        const SizedBox(height: 18),
        Wrap(alignment: WrapAlignment.center, spacing: 12, runSpacing: 12, children: [
          for (final a in kAvatars)
            Semantics(
              button: true,
              selected: _picked == a,
              label: _names[a],
              child: GestureDetector(
                onTap: _busy ? null : () => setState(() => _picked = a),
                child: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: _picked == a ? C.sky : C.page,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: _picked == a ? kAction : Colors.transparent, width: 4),
                  ),
                  child: Avatar(a, size: 96, border: false),
                ),
              ),
            ),
        ]),
        if (_error != null) ErrorNote(_error!),
        const SizedBox(height: 20),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: kAction),
          onPressed: _picked == null || _busy ? null : _save,
          child: Text(_busy ? 'Saving…' : 'Go to my lab'),
        ),
        const SizedBox(height: 10),
        Text('You can change it later on your profile.', textAlign: TextAlign.center, style: nunito(13, color: kQuiet)),
      ],
    );
  }
}

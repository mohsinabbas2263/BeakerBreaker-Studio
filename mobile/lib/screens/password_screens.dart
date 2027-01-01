import 'package:flutter/material.dart';

import '../api/api.dart';
import '../theme.dart';
import '../widgets/auth_card.dart';

/// FR-01.3: ask for a reset link. The server answers the same way whether or not the
/// address has an account, so the confirmation is always the same. The link in the email
/// opens the portal's page, where the new password is chosen.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.email = ''});
  final String email;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  late final _email = TextEditingController(text: widget.email);
  bool _busy = false;
  bool _sent = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_email.text.trim().isEmpty) {
      setState(() => _error = 'Enter your email address.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      await api.post('/forgot-password', {'email': _email.text.trim()});
      if (mounted) setState(() => _sent = true);
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.status == 429 ? 'Too many requests. Please wait a minute and try again.' : e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_sent) {
      return AuthCard(title: 'Check your email 📬', back: true, children: [
        Text('If an account uses ${_email.text.trim()}, a reset link is on its way. The link works once and expires in 60 minutes.',
            textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
        const SizedBox(height: 12),
        Text('No email? Check your spam folder, or ask your school administrator for a sign-in code.',
            textAlign: TextAlign.center, style: nunito(13, color: kQuiet)),
      ]);
    }
    return AuthCard(title: 'Forgot your password?', back: true, children: [
      Text("Enter your email and we'll send you a link to choose a new one.", textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
      const SizedBox(height: 16),
      TextField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        autofillHints: const [AutofillHints.email],
        onSubmitted: (_) => _busy ? null : _send(),
        decoration: const InputDecoration(labelText: 'Email address', hintText: 'student@school.edu.pk'),
      ),
      if (_error != null) ErrorNote(_error!),
      const SizedBox(height: 16),
      FilledButton(
        style: FilledButton.styleFrom(backgroundColor: kAction),
        onPressed: _busy ? null : _send,
        child: Text(_busy ? 'Sending…' : 'Send reset link'),
      ),
      const SizedBox(height: 8),
      TextButton(
        onPressed: () => Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => SignInCodeScreen(email: _email.text.trim()))),
        child: Text('No email? Use a sign-in code', style: nunito(14, color: kLink, weight: FontWeight.w800)),
      ),
    ]);
  }
}

/// FR-01.3, UC-18: choosing a password with a code from the school administrator, for a
/// school whose server sends no email. The code opens an account the administrator already
/// made (FR-01.6); it never makes one.
class SignInCodeScreen extends StatefulWidget {
  const SignInCodeScreen({super.key, this.email = ''});
  final String email;

  @override
  State<SignInCodeScreen> createState() => _SignInCodeScreenState();
}

class _SignInCodeScreenState extends State<SignInCodeScreen> {
  late final _email = TextEditingController(text: widget.email);
  final _code = TextEditingController();
  final _password = TextEditingController();
  final _again = TextEditingController();
  bool _busy = false;
  bool _done = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_email, _code, _password, _again]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    // The server checks all of this again (SR-07); here it only saves a round trip.
    final problem = _email.text.trim().isEmpty || _code.text.trim().isEmpty
        ? 'Enter your email address and your code.'
        : _password.text.length < 8
            ? 'Use at least 8 characters for the password.'
            : _password.text != _again.text
                ? 'The two passwords do not match.'
                : null;
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      await api.post('/sign-in-code', {
        'email': _email.text.trim(),
        'code': _code.text.trim(),
        'password': _password.text,
        'password_confirmation': _again.text,
      });
      if (mounted) setState(() => _done = true);
    } on ApiError catch (e) {
      if (mounted) {
        setState(() => _error = switch (e.status) {
              422 => 'That email address and code do not match, or the code is too old. Check both, or ask your school administrator for a new code.',
              429 => 'Too many attempts. Please wait 15 minutes and try again.',
              _ => e.message,
            });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_done) {
      return AuthCard(title: 'Password saved ✅', children: [
        Text('Sign in with your email address and your new password. The code has now been used and will not work again.',
            textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
        const SizedBox(height: 18),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: kAction),
          onPressed: () => Navigator.pop(context),
          child: const Text('Sign in'),
        ),
      ]);
    }
    return AuthCard(title: 'Use your sign-in code', back: true, children: [
      Text('Type the code your school gave you, then choose your own password.', textAlign: TextAlign.center, style: nunito(15, color: kQuiet)),
      const SizedBox(height: 16),
      TextField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        autofillHints: const [AutofillHints.email],
        textInputAction: TextInputAction.next,
        decoration: const InputDecoration(labelText: 'Email address', hintText: 'student@school.edu.pk'),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _code,
        maxLength: 20,
        autocorrect: false,
        textCapitalization: TextCapitalization.characters,
        textInputAction: TextInputAction.next,
        decoration: const InputDecoration(labelText: 'Sign-in code', hintText: 'XXXXX-XXXXX', counterText: ''),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _password,
        obscureText: true,
        autofillHints: const [AutofillHints.newPassword],
        textInputAction: TextInputAction.next,
        decoration: const InputDecoration(labelText: 'New password'),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _again,
        obscureText: true,
        autofillHints: const [AutofillHints.newPassword],
        onSubmitted: (_) => _busy ? null : _save(),
        decoration: const InputDecoration(labelText: 'Type it again'),
      ),
      if (_error != null) ErrorNote(_error!),
      const SizedBox(height: 16),
      FilledButton(
        style: FilledButton.styleFrom(backgroundColor: kAction),
        onPressed: _busy ? null : _save,
        child: Text(_busy ? 'Saving…' : 'Save password'),
      ),
    ]);
  }
}

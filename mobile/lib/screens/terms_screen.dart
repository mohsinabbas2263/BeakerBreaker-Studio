import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../api/portal.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// The Terms of Use and Privacy Policy. It is the portal's own page, so the app and the
/// portal always show the same words. Scripts stay off: the page is plain text, and with
/// them off every link is a full page load, which [NavigationDelegate] can refuse.
class TermsScreen extends StatefulWidget {
  const TermsScreen({super.key, this.privacy = false});

  /// Opens at the privacy part instead of the top.
  final bool privacy;

  static void open(BuildContext context, {bool privacy = false}) =>
      Navigator.push(context, MaterialPageRoute(builder: (_) => TermsScreen(privacy: privacy)));

  @override
  State<TermsScreen> createState() => _TermsScreenState();
}

class _TermsScreenState extends State<TermsScreen> {
  late final WebViewController _web;
  bool _loading = true;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.disabled)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: (request) {
          final uri = Uri.tryParse(request.url);
          final terms = uri != null && uri.host == portal.host && uri.path.startsWith('/terms');
          return terms ? NavigationDecision.navigate : NavigationDecision.prevent;
        },
        onPageFinished: (_) {
          if (mounted) setState(() => _loading = false);
        },
        onHttpError: (error) {
          // Only the page itself: a missing picture is no reason to hide the words.
          if (error.request?.uri.path.startsWith('/terms') ?? false) _fail();
        },
        onWebResourceError: (error) {
          if (error.isForMainFrame ?? false) _fail();
        },
      ));
    _open();
  }

  void _open() {
    _loading = true;
    _failed = false;
    _web.loadRequest(Uri.parse('${portal.origin}/terms${widget.privacy ? '#privacy' : ''}'));
  }

  void _fail() {
    if (mounted) setState(() => _failed = true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Terms and Privacy')),
      body: _failed
          ? ErrorView(message: 'Could not open the terms. Check your connection.', onRetry: () => setState(_open))
          : Stack(children: [
              Positioned.fill(child: WebViewWidget(controller: _web)),
              if (_loading) const LinearProgressIndicator(color: C.blueD, backgroundColor: C.sky),
            ]),
    );
  }
}

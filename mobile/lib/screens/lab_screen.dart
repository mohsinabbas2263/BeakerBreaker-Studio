import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:provider/provider.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../api/api.dart';
import '../auth.dart';
import '../theme.dart';
import '../widgets/skeleton.dart';
import 'quiz_screen.dart';
import 'run_screen.dart';

/// The address of the web portal. On the live server the portal and the API share one
/// address, so it comes from API_URL; --dart-define=WEB_URL=... sets it when they differ.
const _webUrl = String.fromEnvironment('WEB_URL');
final Uri _portal = Uri.parse(_webUrl.isNotEmpty ? _webUrl : kApiUrl);

/// Game Mode on the 3D bench (FR-03.4). The bench is the web portal's own run page, so
/// the app and the portal show the same laboratory and need no AR. The page plays
/// through the same engine and the same server judge (FR-02.5), and saves each move, so
/// the student can change between this and [RunScreen] in the middle of a run (FR-03.5).
///
/// The page's address says what the student did: the quiz opens as the app's own quiz
/// screen, and leaving the page leaves this screen.
///
/// With [camera] it opens the portal's AR page instead: the bench stands in the phone's
/// own camera picture and is held on the table by the motion sensor and by marks followed
/// in that picture, so it needs no ARCore (FR-05.4). The picture never leaves the phone.
class LabScreen extends StatefulWidget {
  const LabScreen({super.key, required this.experimentId, this.camera = false});
  final int experimentId;
  final bool camera;

  @override
  State<LabScreen> createState() => _LabScreenState();
}

class _LabScreenState extends State<LabScreen> {
  late final WebViewController _web;
  Timer? _slow;
  bool _shown = false;
  bool _left = false;
  String? _error;

  static final _quizPath = RegExp(r'^/experiments/(\d+)/quiz$');

  String get _startPath => widget.camera ? '/ar' : '/experiments/${widget.experimentId}/run';
  String get _startUrl => widget.camera ? '/ar?exp=${widget.experimentId}' : _startPath;

  @override
  void initState() {
    super.initState();
    _web = WebViewController(
      // FR-05.2: the page may use the camera only when the student allowed it to the app.
      onPermissionRequest: (request) async {
        final cameraOnly = request.types.length == 1 && request.types.contains(WebViewPermissionResourceType.camera);
        if (widget.camera && cameraOnly && await Permission.camera.isGranted) {
          await request.grant();
        } else {
          await request.deny();
        }
      },
    )
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFDFF1FA))
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: (request) {
          final uri = Uri.tryParse(request.url);
          if (uri == null || !uri.hasAuthority || uri.host == _portal.host) return NavigationDecision.navigate;
          // The sign-in below belongs to the portal; no other site is opened here.
          if (request.isMainFrame) _fail('The 3D lab could not be opened.');
          return NavigationDecision.prevent;
        },
        onUrlChange: (change) => _follow(change.url),
        onPageFinished: (url) {
          _follow(url);
          if (_pathOf(url) == _startPath) _show();
        },
        onWebResourceError: (error) {
          if (error.isForMainFrame ?? false) _fail('Could not reach the 3D lab. Check your connection.');
        },
      ));
    final platform = _web.platform;
    // The camera picture is a video that must start by itself.
    if (platform is AndroidWebViewController) platform.setMediaPlaybackRequiresUserGesture(false);
    _start();
  }

  @override
  void dispose() {
    _slow?.cancel();
    super.dispose();
  }

  Future<void> _start() async {
    if (widget.camera) await Permission.camera.request(); // FR-05.2
    if (mounted) _open();
  }

  /// Signs the page in as this student, then opens the run. The token goes into the
  /// app's own private web storage, and never into an address (SR-03).
  void _open() {
    _shown = false;
    _error = null;
    _slow?.cancel();
    _slow = Timer(const Duration(seconds: 45), () {
      if (!_shown) _fail('The 3D lab is taking too long to open. Check your connection.');
    });
    String js(Object? value) => jsonEncode(value).replaceAll('<', r'\u003c');
    final token = js(api.token);
    final user = js(jsonEncode(context.read<Auth>().user));
    unawaited(_web.loadHtmlString(
      '<!doctype html><script>'
      'localStorage.setItem("bb_token",$token);'
      'localStorage.setItem("bb_user",$user);'
      'localStorage.setItem("bb_lab_view","3d");'
      'location.replace(${js(_startUrl)});'
      '</script>',
      baseUrl: '${_portal.origin}/',
    ));
  }

  String _pathOf(String? url) {
    final path = Uri.tryParse(url ?? '')?.path ?? '';
    return path.length > 1 && path.endsWith('/') ? path.substring(0, path.length - 1) : path;
  }

  void _show() {
    _slow?.cancel();
    if (mounted && !_shown && _error == null) setState(() => _shown = true);
  }

  void _fail(String message) {
    _slow?.cancel();
    if (mounted && !_left) setState(() => _error = message);
  }

  void _follow(String? url) {
    if (!mounted || _left || _error != null) return;
    final path = _pathOf(url);
    if (path == '/login') return _fail('The 3D lab could not sign you in.');
    // Before the run page is open the address is still the start page's.
    if (path.isEmpty || path == '/' || path == _startPath || !path.startsWith('/')) return;
    _left = true;
    final quiz = _quizPath.firstMatch(path);
    if (quiz != null) {
      final session = int.tryParse(Uri.parse(url!).queryParameters['session'] ?? '');
      Navigator.pushReplacement(context,
          MaterialPageRoute(builder: (_) => QuizScreen(experimentId: int.parse(quiz.group(1)!), sessionId: session)));
    } else {
      Navigator.pop(context);
    }
  }

  void _simple() => Navigator.pushReplacement(
      context, MaterialPageRoute(builder: (_) => RunScreen(experimentId: widget.experimentId)));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFDFF1FA),
      appBar: _shown && _error == null ? null : AppBar(title: Text(widget.camera ? 'AR Mode' : '3D Lab')),
      body: SafeArea(
        child: _error != null
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Text(_error!, textAlign: TextAlign.center, style: fredoka(17)),
                    const SizedBox(height: 16),
                    FilledButton(onPressed: () => setState(_open), child: const Text('Try again')),
                    TextButton(
                      onPressed: _simple,
                      child: Text('Continue without 3D', style: nunito(14, color: C.blueD, weight: FontWeight.w900)),
                    ),
                  ]),
                ),
              )
            : Stack(children: [
                Positioned.fill(child: WebViewWidget(controller: _web)),
                if (!_shown)
                  const Positioned.fill(
                    child: ColoredBox(color: Color(0xFFDFF1FA), child: Skeleton(Skeletons.bench)),
                  ),
              ]),
      ),
    );
  }
}

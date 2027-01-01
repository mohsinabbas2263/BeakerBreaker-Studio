import 'api.dart';

/// The address of the web portal. On the live server the portal and the API share one
/// address, so it comes from API_URL; --dart-define=WEB_URL=... sets it when they differ.
const _webUrl = String.fromEnvironment('WEB_URL');
final Uri portal = Uri.parse(_webUrl.isNotEmpty ? _webUrl : kApiUrl);

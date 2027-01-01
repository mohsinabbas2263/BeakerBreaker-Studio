import 'package:beaker_breakers/auth.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the terms are asked only when the server says they are not agreed to', () {
    final auth = Auth();
    expect(auth.mustAcceptTerms, isFalse); // nobody signed in
    auth.user = {'terms_accepted': false, 'avatar_key': null};
    expect(auth.mustAcceptTerms, isTrue);
    auth.user = {'avatar_key': null}; // a server from before the terms
    expect(auth.mustAcceptTerms, isFalse);
  });

  test('the avatar is asked until one is chosen', () {
    final auth = Auth()..user = {'terms_accepted': true, 'avatar_key': null};
    expect(auth.mustChooseAvatar, isTrue);
    auth.patchUser({'avatar_key': 'avatar-boy1'});
    expect(auth.mustChooseAvatar, isFalse);
  });
}

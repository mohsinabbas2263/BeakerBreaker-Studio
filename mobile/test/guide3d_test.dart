import 'package:beaker_breakers/ar/bench.dart';
import 'package:beaker_breakers/ar/guide3d.dart';
import 'package:beaker_breakers/widgets/common.dart';
import 'package:flutter_test/flutter_test.dart';

const _moods = ['idle', 'point', 'think', 'happy', 'party', 'oops', 'worried'];

void main() {
  test('every profile avatar has a look of its own, and an unknown one still gets a guide', () {
    expect(kAvatars.map((a) => guideLook(a).shirt).toSet().length, kAvatars.length);
    expect(guideLook(null), same(guideLook('avatar-girl1')));
    expect(guideLook('nobody'), same(guideLook('avatar-girl1')));
  });

  test('in every mood the guide stands on the desk at bench size', () {
    for (final mood in _moods) {
      for (final p in guidePrims(guideLook('avatar-boy1'), guidePose(mood))) {
        final half = p.shape == Shape.sphere ? p.size.$1 : p.size.$2 / 2;
        expect(p.horizontal, isFalse, reason: mood);
        expect(p.shape, isNot(Shape.box), reason: mood);
        expect(p.pos.$2 - half, greaterThan(-.005), reason: '$mood goes through the desk');
        expect(p.pos.$2 + half, lessThan(.26), reason: '$mood is too tall');
      }
    }
  });

  test('joy and worry pass, pointing stays', () {
    expect(guideFrames('happy').length, 2);
    expect(guideFrames('worried').last.$2, 0);
    expect(guideFrames('point').single.$1.leftOut, guidePose('point').leftOut);
    expect(guideMoment('happy', 9, 9, still: true).leftOut, guidePose('idle').leftOut);
  });
}

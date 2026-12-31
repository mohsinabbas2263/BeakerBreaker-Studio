import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'bench.dart';

/// The AI assistant as a small three dimensional lab partner who stands on the desk
/// beside the bench in AR mode (report Section 1.4). It points at the work and acts out
/// how each move went; what it says stays in the panel, which screen readers can read.
///
/// The app's copy of the web portal's components/lab3d/guide.ts. The figure is made only
/// of balls and upright cylinders, so that ARCore, ARKit and the simulation can all draw
/// it from the same list (bench.dart) and no model file is needed. The design is the
/// project's own: one look for each profile avatar (kAvatars).
class GuideLook {
  const GuideLook({required this.hair, required this.skin, required this.shirt, required this.trousers, required this.long});
  final Color hair;
  final Color skin;
  final Color shirt;
  final Color trousers;

  /// Hair down to the shoulders.
  final bool long;
}

const _looks = <String, GuideLook>{
  'avatar-girl1': GuideLook(hair: Color(0xFF8A4329), skin: Color(0xFFF3C199), shirt: Color(0xFF9575CD), trousers: Color(0xFF3D5A80), long: true),
  'avatar-girl2': GuideLook(hair: Color(0xFF4A2C22), skin: Color(0xFFE9B48A), shirt: Color(0xFFFF8A50), trousers: Color(0xFF2D5F5D), long: true),
  'avatar-boy1': GuideLook(hair: Color(0xFF3A2620), skin: Color(0xFFE3AA7D), shirt: Color(0xFF29B6F6), trousers: Color(0xFF3B4252), long: false),
  'avatar-boy2': GuideLook(hair: Color(0xFF7A4A2B), skin: Color(0xFFF0BD92), shirt: Color(0xFF4CAF82), trousers: Color(0xFF5B4A3F), long: false),
};

GuideLook guideLook(String? avatarKey) => _looks[avatarKey] ?? _looks['avatar-girl1']!;

/// How the figure holds itself. Angles are in radians: `out` lifts an arm to the side
/// (0 hangs down, about 3 is straight up), `fwd` brings it to the front.
class GuidePose {
  const GuidePose({
    this.leftOut = .2, this.leftFwd = .1, this.rightOut = .2, this.rightFwd = .1,
    this.smile = .6, this.brow = 0, this.hop = 0, this.headX = 0, this.mouthOpen = 0,
  });
  final double leftOut;
  final double leftFwd;
  final double rightOut;
  final double rightFwd;

  /// 1 is a big smile, -1 is a worried mouth.
  final double smile;
  final double brow;

  /// Metres off the desk.
  final double hop;

  /// The head leans this far to one side, in metres.
  final double headX;
  final double mouthOpen;

  GuidePose toward(GuidePose to, double k) => GuidePose(
        leftOut: _mix(leftOut, to.leftOut, k),
        leftFwd: _mix(leftFwd, to.leftFwd, k),
        rightOut: _mix(rightOut, to.rightOut, k),
        rightFwd: _mix(rightFwd, to.rightFwd, k),
        smile: _mix(smile, to.smile, k),
        brow: _mix(brow, to.brow, k),
        hop: _mix(hop, to.hop, k),
        headX: _mix(headX, to.headX, k),
        mouthOpen: _mix(mouthOpen, to.mouthOpen, k),
      );
}

double _mix(double a, double b, double k) => a + (b - a) * k;

const _idle = GuidePose();

/// The pose for each mood the server sends. The bench is on the figure's left hand side.
const _poses = <String, GuidePose>{
  'idle': _idle,
  'point': GuidePose(leftOut: 1.35, leftFwd: .35, brow: .3),
  'think': GuidePose(leftOut: .25, leftFwd: .7, rightOut: .9, rightFwd: 2.35, smile: .1, brow: .5, headX: .004),
  'happy': GuidePose(leftOut: 2.6, rightOut: 2.6, smile: 1, brow: .6),
  'party': GuidePose(leftOut: 2.8, rightOut: 2.8, smile: 1, brow: .7),
  'oops': GuidePose(leftOut: .6, leftFwd: .9, rightOut: .6, rightFwd: .9, smile: -.3, brow: -.2, headX: -.004),
  'worried': GuidePose(leftOut: 1.1, leftFwd: 2.2, rightOut: 1.1, rightFwd: 2.2, smile: -.9, brow: -.6),
};

GuidePose guidePose(String mood) => _poses[mood] ?? _idle;

/// The pose at a moment: [since] seconds into the mood, [talking] while the line is new.
/// [t] is a running clock for breathing. Joy and worry pass; pointing eases off later.
GuidePose guideMoment(String mood, double since, double t, {bool talking = false, bool still = false}) {
  final passing = mood == 'happy' || mood == 'party' || mood == 'oops' || mood == 'worried';
  final held = passing ? 3.2 : 6.0;
  final base = since > held ? _idle : guidePose(mood);
  if (still) return base;
  final cheer = (mood == 'happy' || mood == 'party') && since < 3 ? 1 - since / 3 : 0.0;
  final no = (mood == 'oops' || mood == 'worried') && since < 1.3 ? math.sin(since * 14) * .004 : 0.0;
  final wave = math.sin(t * 13) * .22 * cheer;
  final breathe = math.sin(t * 1.9) * .03;
  return GuidePose(
    leftOut: base.leftOut + wave + breathe,
    leftFwd: base.leftFwd,
    rightOut: base.rightOut - wave + breathe,
    rightFwd: base.rightFwd,
    smile: base.smile,
    brow: base.brow,
    hop: math.sin(since * 7.5).abs() * .02 * cheer,
    headX: base.headX + no,
    mouthOpen: talking ? math.sin(t * 11).abs() * .8 + .2 : 0,
  );
}

/// Where the figure stands: on the desk behind the bench, to its left.
const guideSpot = (-0.178, 0.0, -0.175);

/// The figure as plain shapes, standing at [at] and facing the student (+z).
/// About 23 cm tall, as high as the clamp stand on the bench.
List<Prim> guidePrims(GuideLook look, GuidePose pose, {(double, double, double) at = guideSpot}) {
  final (ax, ay, az) = at;
  final out = <Prim>[];
  final up = pose.hop;
  const coat = Color(0xFFF7FAFC);
  const shoe = Color(0xFF37474F);
  const frame = Color(0xFF0277BD);
  const lens = Color(0xFFBFE9FB);
  const dark = Color(0xFF2B2320);

  void ball(double x, double y, double z, double r, Color c, [double opacity = 1]) {
    out.add(Prim(Shape.sphere, (r, 0, 0), (ax + x, ay + y + up, az + z), c, opacity: opacity));
  }

  void column(double x, double bottom, double h, double r, Color c) {
    out.add(Prim(Shape.cylinder, (r, h, 0), (ax + x, ay + bottom + h / 2 + up, az), c));
  }

  // Shoes and legs.
  for (final s in [-1.0, 1.0]) {
    ball(s * .017, .009, .006, .0125, shoe);
    column(s * .0165, .010, .045, .0115, look.trousers);
  }

  // The lab coat: wide at the hem, narrow at the shoulders, with a collar and buttons.
  column(0, .050, .024, .0385, coat);
  column(0, .072, .024, .0345, coat);
  column(0, .094, .022, .0310, coat);
  ball(0, .115, 0, .0290, coat);
  ball(0, .1265, .0150, .0125, look.shirt);
  for (var i = 0; i < 3; i++) {
    ball(0, .064 + i * .015, .0385 - i * .0035, .0020, const Color(0xFF7F93A1));
  }
  ball(-.0165, .101, .0275, .0030, frame);

  // Each arm is a string of balls from the shoulder, so any pose needs only two angles.
  void arm(double side, double lift, double fwd) {
    final dx = math.sin(lift) * math.cos(fwd) * side;
    final dy = -math.cos(lift) * math.cos(fwd);
    final dz = math.sin(fwd);
    const steps = 7;
    for (var i = 0; i < steps; i++) {
      final d = .004 + i * .0078;
      ball(side * .0285 + dx * d, .117 + dy * d, dz * d, .0092, coat);
    }
    const hand = .004 + steps * .0078 + .003;
    ball(side * .0285 + dx * hand, .117 + dy * hand, dz * hand, .0090, look.skin);
  }

  arm(1, pose.leftOut, pose.leftFwd);
  arm(-1, pose.rightOut, pose.rightFwd);

  // Neck and head. The head is big, so that the face can be read on a phone.
  final hx = pose.headX;
  const hy = .176;
  const r = .0400;
  column(hx / 2, .134, .012, .0100, look.skin);
  // Hair behind the face, tipped back off the forehead.
  ball(hx, hy + .0060, -.0070, r + .0015, look.hair);
  if (look.long) {
    for (final s in [-1.0, 1.0]) {
      for (var i = 0; i < 4; i++) {
        ball(hx + s * (.0365 + (i.isEven ? 0 : .003)), hy - .004 - i * .0135, -.007, .0125 - i * .0008, look.hair);
      }
    }
  }
  ball(hx, hy, 0, r, look.skin);
  for (final s in [-1.0, 1.0]) {
    ball(hx + s * .0400, hy - .004, .002, .0070, look.skin);
  }
  // The fringe.
  for (var i = 0; i < 7; i++) {
    final a = (i - 3) * .36;
    ball(hx + math.sin(a) * .0330, hy + .0235 - (i - 3).abs() * .0022, math.cos(a) * .0245 + .0005, .0105, look.hair);
  }

  // The crown: seen from above, as on a desk, the top of the head has hair too.
  for (var i = 0; i < 5; i++) {
    final a = (i - 2) * .42;
    ball(hx + math.sin(a) * .0255, hy + math.cos(a) * .0255, -.0040, .0165, look.hair);
  }

  // Safety goggles pushed up on the hair: the first rule of the lab.
  for (final s in [-1.0, 1.0]) {
    ball(hx + s * .0125, hy + .0345, .0265, .0095, frame);
    ball(hx + s * .0125, hy + .0350, .0300, .0078, lens);
  }
  ball(hx, hy + .0345, .0300, .0030, frame);

  // The face.
  for (final s in [-1.0, 1.0]) {
    ball(hx + s * .0145, hy - .001, .0362, .0046, dark);
    ball(hx + s * .0145 + .0014, hy + .0010, .0402, .0013, Colors.white);
    ball(hx + s * .0235, hy - .0125, .0285, .0058, const Color(0xFFF2A08E));
    for (var i = -1; i <= 1; i++) {
      final slope = pose.brow < 0 ? -i * s * pose.brow * -.0022 : 0.0;
      ball(hx + s * .0145 + i * .0027, hy + .0098 + pose.brow * .0025 + slope, .0372, .0014, look.hair);
    }
  }
  ball(hx, hy - .0070, .0395, .0025, look.skin);
  if (pose.mouthOpen > .3) {
    ball(hx, hy - .0165, .0355, .0022 + pose.mouthOpen * .0020, const Color(0xFF7A2A26));
  } else {
    for (var i = -4; i <= 4; i++) {
      final bend = (i * i / 16 - .5) * .0065 * pose.smile;
      ball(hx + i * .0021, hy - .0165 + bend, .0362 - (i * i) * .00006, .0016, const Color(0xFF8C3B32));
    }
  }
  return out;
}

/// Live AR swaps whole figures instead of moving every ball: the poses to show for a
/// mood, and for how long, in milliseconds. The last one stays.
List<(GuidePose, int)> guideFrames(String mood) {
  final p = guidePose(mood);
  switch (mood) {
    case 'happy':
    case 'party':
    case 'oops':
    case 'worried':
      return [(p, 2800), (_idle, 0)];
    default:
      return [(p, 0)];
  }
}

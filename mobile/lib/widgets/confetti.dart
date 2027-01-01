import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme.dart';

/// The prototype's celebration burst over [child], when [fire] becomes true. Not at all
/// when the phone is set to reduce motion (NFR-08). Leave it around the page all the time:
/// adding it later would build the page again and lose what the student chose.
class Confetti extends StatefulWidget {
  const Confetti({super.key, required this.fire, required this.child});
  final bool fire;
  final Widget child;

  @override
  State<Confetti> createState() => _ConfettiState();
}

class _ConfettiState extends State<Confetti> with SingleTickerProviderStateMixin {
  static const _colours = [C.blue, C.green, C.orange, C.purple, C.yellow];
  final _random = math.Random();
  late final AnimationController _fall = AnimationController(vsync: this, duration: const Duration(milliseconds: 3200));
  late final List<_Piece> _pieces = [
    for (var i = 0; i < 70; i++)
      _Piece(_random.nextDouble(), _random.nextDouble() * .2, _random.nextDouble() * math.pi * 2, _colours[i % _colours.length]),
  ];
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _burst();
  }

  @override
  void didUpdateWidget(Confetti old) {
    super.didUpdateWidget(old);
    if (!widget.fire) _fall.reset();
    _burst();
  }

  void _burst() {
    if (widget.fire && _fall.isDismissed && !MediaQuery.disableAnimationsOf(context)) _fall.forward();
  }

  @override
  void dispose() {
    _fall.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
        foregroundPainter: _Burst(_fall, _pieces),
        child: widget.child,
      );
}

class _Piece {
  const _Piece(this.left, this.delay, this.turn, this.colour);
  final double left, delay, turn;
  final Color colour;
}

class _Burst extends CustomPainter {
  _Burst(this.fall, this.pieces) : super(repaint: fall);
  final Animation<double> fall;
  final List<_Piece> pieces;

  @override
  void paint(Canvas canvas, Size size) {
    if (fall.value == 0 || fall.value == 1) return;
    for (final p in pieces) {
      final t = ((fall.value - p.delay) / (1 - p.delay)).clamp(0.0, 1.0);
      if (t == 0) continue;
      canvas
        ..save()
        ..translate(p.left * size.width, t * (size.height + 40) - 20)
        ..rotate(p.turn + t * 12)
        ..drawRect(const Rect.fromLTWH(-5, -7, 10, 14), Paint()..color = p.colour.withValues(alpha: 1 - t * t))
        ..restore();
    }
  }

  @override
  bool shouldRepaint(_Burst old) => false;
}

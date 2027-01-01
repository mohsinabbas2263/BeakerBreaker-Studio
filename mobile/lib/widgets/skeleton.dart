import 'package:flutter/material.dart';

import '../theme.dart';

/// Loading shapes, the app's copy of the web portal's components/ui/Skeleton.tsx. Each
/// one has the size and place of what is coming, so a screen opens at once and nothing
/// jumps when the data arrives.
enum Skeletons { home, experiments, detail, list, profile, report, quiz, run, bench }

class Skeleton extends StatefulWidget {
  const Skeleton(this.kind, {super.key});
  final Skeletons kind;

  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _sweep = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // A phone set to "remove animations" gets the same shapes, standing still.
    if (MediaQuery.of(context).disableAnimations) {
      _sweep.stop();
    } else if (!_sweep.isAnimating) {
      _sweep.repeat();
    }
  }

  @override
  void dispose() {
    _sweep.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // One calm message for a screen reader, not twenty empty boxes.
    return Semantics(
      label: 'Loading',
      liveRegion: true,
      child: ExcludeSemantics(
        child: _Sweep(
          animation: _sweep,
          child: ListView(
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: switch (widget.kind) {
              Skeletons.home => _home,
              Skeletons.experiments => _experiments,
              Skeletons.detail => _detail,
              Skeletons.list => [for (var i = 0; i < 7; i++) _row(i)],
              Skeletons.profile => _profile,
              Skeletons.report => _report,
              Skeletons.quiz => _quiz,
              Skeletons.run => _run,
              Skeletons.bench => _bench,
            },
          ),
        ),
      ),
    );
  }
}

class _Sweep extends InheritedWidget {
  const _Sweep({required this.animation, required super.child});
  final Animation<double> animation;

  static Animation<double> of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_Sweep>()!.animation;

  @override
  bool updateShouldNotify(_Sweep old) => old.animation != animation;
}

/// One grey shape with the light passing over it.
class _Bone extends StatelessWidget {
  const _Bone(this.height, {this.width, this.radius = 10});
  const _Bone.circle(double size) : height = size, width = size, radius = size;
  final double height;
  final double? width;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final sweep = _Sweep.of(context);
    return AnimatedBuilder(
      animation: sweep,
      builder: (context, _) {
        final x = sweep.value * 4 - 2;
        return Container(
          width: width,
          height: height,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(radius),
            gradient: LinearGradient(
              begin: Alignment(x - 1, 0),
              end: Alignment(x + 1, 0),
              colors: const [Color(0xFFDDE7EE), Color(0xFFF3F8FB), Color(0xFFDDE7EE)],
            ),
          ),
        );
      },
    );
  }
}

/// A line of text that fills part of the width.
Widget _line(double part, double height) =>
    Align(alignment: Alignment.centerLeft, child: FractionallySizedBox(widthFactor: part, child: _Bone(height)));

const _gap = SizedBox(height: 14);
const _small = SizedBox(height: 8);

Widget _row(int i, {double icon = 40}) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: BBCard(
        child: Row(children: [
          _Bone.circle(icon),
          const SizedBox(width: 12),
          Expanded(child: Column(children: [_line(.8 - (i % 3) * .12, 15), _small, _line(.45, 11)])),
          const SizedBox(width: 12),
          const _Bone(14, width: 40),
        ]),
      ),
    );

final List<Widget> _home = [
  Row(children: [
    const _Bone.circle(56),
    const SizedBox(width: 12),
    Expanded(child: Column(children: [_line(.85, 20), _small, _line(.6, 13)])),
  ]),
  _gap,
  const _Bone(72, radius: 18),
  _gap,
  BBCard(child: Column(children: [_line(.55, 18), for (var i = 0; i < 3; i++) const Padding(padding: EdgeInsets.only(top: 10), child: _Bone(48, radius: 16))])),
  _gap,
  Row(children: [
    for (var i = 0; i < 2; i++) ...[
      if (i > 0) const SizedBox(width: 12),
      Expanded(child: BBCard(child: Column(children: [const Align(alignment: Alignment.centerLeft, child: _Bone(32, width: 32)), _small, _line(.8, 15), _small, _line(.6, 11)]))),
    ],
  ]),
  const SizedBox(height: 20),
  for (var i = 0; i < 2; i++) _row(i),
];

final List<Widget> _experiments = [
  const Row(children: [
    _Bone(34, width: 52, radius: 20),
    SizedBox(width: 8),
    Expanded(child: _Bone(34, radius: 20)),
    SizedBox(width: 8),
    Expanded(child: _Bone(34, radius: 20)),
  ]),
  _gap,
  for (var i = 0; i < 5; i++)
    Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: BBCard(
        padding: EdgeInsets.zero,
        child: Column(children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: const BoxDecoration(color: C.sky, borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
            child: Row(children: [
              const _Bone(40, width: 40, radius: 14),
              const SizedBox(width: 12),
              Expanded(child: Column(children: [_line(.8 - (i % 3) * .1, 16), _small, _line(.35, 11)])),
            ]),
          ),
          const Padding(
            padding: EdgeInsets.all(12),
            child: Row(children: [_Bone(22, width: 56, radius: 20), SizedBox(width: 10), _Bone(12, width: 56), Spacer(), _Bone(13, width: 48)]),
          ),
        ]),
      ),
    ),
];

final List<Widget> _detail = [
  const Center(child: _Bone(64, width: 64, radius: 18)),
  _gap,
  const Center(child: _Bone(24, width: 230)),
  _gap,
  const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
    _Bone(22, width: 70, radius: 20), SizedBox(width: 8), _Bone(22, width: 60, radius: 20), SizedBox(width: 8), _Bone(22, width: 64, radius: 20),
  ]),
  _gap,
  BBCard(child: Column(children: [_line(.35, 12), _small, _line(.8, 16), _small, _line(1, 12), _small, _line(.7, 12)])),
  _gap,
  BBCard(
    child: Column(children: [
      _line(.25, 16),
      for (var i = 0; i < 6; i++)
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Row(children: [const _Bone.circle(26), const SizedBox(width: 10), Expanded(child: _line(.75 - (i % 3) * .12, 14))]),
        ),
    ]),
  ),
  _gap,
  const _Bone(52, radius: 16),
];

final List<Widget> _profile = [
  const Center(child: _Bone.circle(96)),
  _gap,
  const Center(child: _Bone(22, width: 160)),
  _small,
  const Center(child: _Bone(13, width: 110)),
  const SizedBox(height: 20),
  for (var row = 0; row < 2; row++)
    Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(children: [
        for (var i = 0; i < 2; i++) ...[
          if (i > 0) const SizedBox(width: 12),
          const Expanded(child: BBCard(child: Column(children: [_Bone(22, width: 64), _small, _Bone(12, width: 84)]))),
        ],
      ]),
    ),
  BBCard(child: Column(children: [_line(.4, 16), _gap, const _Bone(56, radius: 14)])),
];

final List<Widget> _report = [
  BBCard(color: C.sky, child: Column(children: [const _Bone(22, width: 180), _small, _line(1, 13), _small, _line(.8, 13)])),
  _gap,
  BBCard(
    child: Column(children: [
      for (var i = 0; i < 6; i++) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Column(children: [_line(.4, 14), _small, const _Bone(8)])),
    ]),
  ),
];

final List<Widget> _quiz = [
  _line(.7, 20),
  _gap,
  for (var q = 0; q < 2; q++)
    Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: BBCard(
        child: Column(children: [_line(.95, 15), _small, _line(.6, 15), for (var i = 0; i < 4; i++) const Padding(padding: EdgeInsets.only(top: 10), child: _Bone(44, radius: 14))]),
      ),
    ),
];

final List<Widget> _run = [
  BBCard(child: Column(children: [_line(.3, 12), _small, const _Bone(10)])),
  _gap,
  Row(children: [const _Bone.circle(56), const SizedBox(width: 12), const Expanded(child: _Bone(64, radius: 18))]),
  _gap,
  BBCard(
    child: Column(children: [
      _line(.6, 17), _small, _line(.95, 13), _gap,
      for (var r = 0; r < 2; r++)
        const Padding(
          padding: EdgeInsets.only(bottom: 12),
          child: Row(children: [Expanded(child: _Bone(92, radius: 16)), SizedBox(width: 12), Expanded(child: _Bone(92, radius: 16))]),
        ),
    ]),
  ),
];

final List<Widget> _bench = [
  const SizedBox(height: 60),
  const Row(crossAxisAlignment: CrossAxisAlignment.end, mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
    _Bone(90, width: 64, radius: 16), _Bone(150, width: 34, radius: 17), _Bone(110, width: 80, radius: 20), _Bone(70, width: 54, radius: 16),
  ]),
  const SizedBox(height: 10),
  const _Bone(16, radius: 8),
  const SizedBox(height: 70),
  BBCard(child: Column(children: [_line(1, 6), _gap, _line(.65, 20), _small, _line(.95, 14), _gap, const _Bone(56, radius: 16), _gap, const _Bone(44, radius: 14)])),
];

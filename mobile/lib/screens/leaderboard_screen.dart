import 'package:flutter/material.dart';

import '../api/api.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// wf_S07. FR-07.1: name, avatar, rank level and points only; nothing else about
/// any other student is shown (SR-08).
class LeaderboardScreen extends StatelessWidget {
  const LeaderboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Leaderboard 🏆')),
      body: Loader(
        load: () => api.get('/leaderboard'),
        builder: (context, d, reload) {
          final rows = (d['rows'] as List).cast<Json>();
          final mine = d['me'] as Json?;
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: rows.length + 1,
              separatorBuilder: (context, i) => const SizedBox(height: 8),
              itemBuilder: (context, n) {
                if (n == 0) return _mine(mine, rows.isEmpty);
                final r = rows[n - 1];
                final me = r['is_me'] == true;
                final pos = r['position'] as int;
                final medal = pos == 1 ? '🥇' : pos == 2 ? '🥈' : pos == 3 ? '🥉' : '$pos';
                return BBCard(
                  color: me ? C.sky : Colors.white,
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Row(children: [
                    SizedBox(width: 34, child: Text(medal, textAlign: TextAlign.center, style: fredoka(pos <= 3 ? 22 : 16, color: C.sub))),
                    const SizedBox(width: 8),
                    Avatar(r['avatar_key'] as String?, size: 40),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${r['display_name']}${me ? ' (you)' : ''}', style: fredoka(15)),
                        Text('${r['rank_name']}', style: nunito(12, color: C.sub)),
                      ]),
                    ),
                    Text('${r['total_points']} XP', style: nunito(14, color: C.orangeD, weight: FontWeight.w900)),
                  ]),
                );
              },
            ),
          );
        },
      ),
    );
  }

  /// The student's own place, at the top, so nobody has to look for it in a long class.
  Widget _mine(Json? me, bool nobody) {
    if (me == null || nobody) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Text('No classmates yet. Be the first!', textAlign: TextAlign.center, style: nunito(15, color: C.sub)),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: BBCard(
        color: C.sky,
        child: Row(children: [
          Text('#${me['position']}', style: fredoka(22, color: const Color(0xFF0277BD))),
          const SizedBox(width: 12),
          Avatar(me['avatar_key'] as String?, size: 44),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('You', style: fredoka(16)),
              Text('${me['rank_name']}', style: nunito(12, color: C.sub)),
            ]),
          ),
          Text('${me['total_points']} XP', style: nunito(15, color: C.orangeD, weight: FontWeight.w900)),
        ]),
      ),
    );
  }
}

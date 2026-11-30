export const LEADERS = [
  { id: 'hachi', name: 'ゴロ軍曹', animal: 'kuma', unlock: 0, skill: '突撃', skillDesc: '前へ走り、通り道の敵をなぎ倒す。歩兵も 5 秒速くなる。', passive: '歩兵の速さ +10%', charge: 16, aim: false, accent: 0xe8a823 },
  { id: 'moku', name: 'モク砲兵長', animal: 'uma', unlock: 6, skill: '集中砲撃', skillDesc: 'なぞった所に 3 発うちこむ。', passive: '砲兵の射程 +15%', charge: 18, aim: true, accent: 0xcf4a2e },
  { id: 'rin', name: 'リン整備士', animal: 'zou', unlock: 12, skill: '修理', skillDesc: 'まわりの味方を直す（ゾウは多め）。', passive: 'ゾウの体力 +15%', charge: 20, aim: false, accent: 0x3aa6dc },
  { id: 'yuki', name: 'ユキ狙撃手', animal: 'usagi', unlock: 18, skill: '狙い撃ち', skillDesc: 'いちばん大きな敵に大きな一撃。', passive: '隊長の射程 +30%', charge: 14, aim: false, accent: 0xf2f2f2 },
  { id: 'goro', name: 'ハチ工兵', animal: 'inu', unlock: 24, skill: '土のう', skillDesc: '8 秒間、まわりの味方の受ける傷が半分。', passive: '守りのステージで受ける傷 −10%', charge: 20, aim: false, accent: 0xc9b483 },
  { id: 'mio', name: 'レオ通信兵', animal: 'lion', unlock: 30, skill: '増援', skillDesc: 'ほえて、灰色のどうぶつを 5 体その場で塗り、味方にする。', passive: 'ブリスターのどうぶつ +30%', charge: 22, aim: false, accent: 0xe57fa2 },
];
export const leaderById = (id) => LEADERS.find((l) => l.id === id) || LEADERS[0];

// What the mech learns to do over the campaign. `night`: comes by itself from that night on; `cost`: bought with parts; `needs`: of no use without that one.
// Free play, the three-line defence and the breakthrough have them all. A pilot on foot can always dodge and jump.
export const ABILITIES = {
  rockets: { name: '어깨 로켓', key: '우클릭', desc: '두꺼운 껍데기를 부수는 일제 사격', night: 2 },
  dash: { name: '돌진', key: 'Shift', desc: '잠깐 무적, 작은 적은 들이받음', cost: 35 },
  airJump: { name: '공중 분사', key: '공중에서 Space', desc: '한 번 더 솟구쳐 지뢰밭과 지붕을 넘음', cost: 40, rise: 1.15 }, // rise: × the speed of a jump
  slam: {
    name: '충격 착지', key: '착지할 때', desc: '주변 무리를 밀치고 지뢰를 터뜨림', cost: 45,
    radius: 150, damage: 16, ap: 4, knock: 460, cooldown: 2.5, from: 0.75, // from: the least impact of a landing (1: a full jump) that sets it off
  },
  seeker: {
    name: '유도 로켓', key: '우클릭', needs: 'rockets', desc: '로켓이 두꺼운 적을 찾아감', cost: 50,
    reach: 260, // how far around the aimed spot a rocket finds its own target
    least: 3, // armour of a machine worth a rocket of its own
    each: 2, // rockets sent at one machine
    armor: 90, // each level of a machine's armour is worth being this much nearer
  },
};

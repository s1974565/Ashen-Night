// What one has to do, for the screens before a mission (ui/orders.js): two or three short lines each, in the order they are done. A list, or a function of
// {place, trucks, walls, leaveFrom}: numbers come from there, never from here. Only what the story has told by then: no surprise of the night, no way it may go wrong, no weapon.
const WALLS = ({ walls }) => [`Break through ${walls} walls`, 'Destroy the large base'];
const ROOF = [['Thick roof', 'It stops strikes until it comes down.']];
const closed = (where) => [['No strikes', where]];
const GATES = ['Stop the swarm at the floodgates', 'Hold the guide tower until dawn'];

export default {
  head: 'Objectives',
  goals: {
    1: ['Stop the swarm at the wall', 'Hold Reedwater until dawn'],
    2: ({ place }) => (place === 'generator'
      ? ['Stop the swarm at the power complex', 'Protect the machinery until dawn']
      : ['Stop the swarm at Newfield Station', 'Protect the trains until dawn']),
    3: ['Destroy every nest', 'Investigate the distress calls'],
    4: GATES,
    5: ({ trucks }) => ['Clear the road', `Escort ${trucks} carriers to the gates`],
    6: WALLS,
    7: ['Stop the stragglers', 'Hold out until the Ark comes'],
    skirmish: ({ leaveFrom }) => ['Fight off the waves', `Leave from wave ${leaveFrom} on`],
    defence: GATES,
    breach: WALLS,
  },
  limitsHead: 'Limits',
  /** Of a strike that cannot be called there; parts: what went into it and has come back, if anything. */
  closed: (parts) => (parts ? `unavailable (${parts} parts returned)` : 'unavailable'),
  /** Over what the nights before have brought (T.screens.mods). */
  rewardsHead: 'Support',
  /** How the nights before went, to pick for a night from the menu (story/results.js): what each row is about and its options by name; one without a word here is a number (count). */
  results: {
    head: 'Story results', record: 'My record', restore: 'Back to my record', nothing: 'No support', locked: 'Make a locked choice in the story to open it.', count: (n) => `${n}`,
    rows: {
      place: ['Destination', { generator: 'Power complex', clinic: 'Newfield Station' }],
      station: ['Newfield Station', { held: 'Held', lost: 'Lost' }],
      gates: ['Front floodgate', { held: 'Held', lost: 'Lost' }],
      trucks: ['Carriers escorted', {}],
      survivors: ['Breakthrough survivors', { none: 'None', usual: 'Average', many: 'Many', own: 'My record' }],
      power: ['Power complex', { held: 'Held', lost: 'Lost' }],
    },
  },
  /** What binds the player besides, as [what, its rule], only where a mission has such a rule: by its id, a list or a function as above. They have to stay as true as the simulation is (test/orders.test.mjs). */
  limits: {
    1: closed('village, shelter'),
    2: ({ place }) => closed(place === 'generator' ? 'machinery, work sites' : 'inside the station'),
    3: [['Thick ash', 'You see less far.']],
    5: closed('convoy carriers'),
    6: ROOF,
    breach: ROOF,
  },
};

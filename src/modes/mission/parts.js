// MISSION: the parts that are built on the shared game.
import { crew } from '../../soldiers/crew.js';
import { MissionSheet } from './sheet.js';
import { fighters } from './fighters.js';
export default { crew, fighters, Summary: MissionSheet, duo: async () => (await import('../../soldiers/duo.js')).SoldierDuo };

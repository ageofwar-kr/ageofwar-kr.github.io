// 드카 시뮬연구소 v1.0 — 부트스트랩 & 테스트 API
import { Sim } from './sim-core.js';
import { Renderer } from './render.js';
import { LLM, dayKeyKST, nextResetKST } from './llm.js';
import { App } from './ui.js';
import { MAPS, DAY_LEN, TICK, GEMINI_CHAIN, APP_VER } from './data.js';

const hooks = {
  onJournal: e => app && app.onJournal(e),
  onToast: t => app && app.onToast(t),
  onDay: () => app && app.onDay(),
  onEnd: (rep, reason) => app && app.onEnd(rep, reason),
  onPersonChange: p => app && app.onPersonChange(p),
  onPeopleChange: () => app && app.onPeopleChange(),
  onGroupApplied: cfg => app && app.onGroupApplied(cfg),
  onMoral: m => app && app.onMoral(m),
  onMissions: () => app && app.refreshDynamic && app.refreshDynamic(),
  onKnock: k => app && app.onKnock(k),
  onKnockResolved: () => app && app.updateHUD(),
};

const sim = new Sim(hooks);
const renderer = new Renderer(document.getElementById('cv'));
const llm = new LLM();
const app = new App({ sim, llm, renderer });
app.start();

const api = {
  version: APP_VER,
  app, sim, llm, renderer,
  dayKeyKST, nextResetKST, GEMINI_CHAIN, DAY_LEN,
  state() {
    const st = sim.world.stats();
    return {
      mapId: sim.mapId, seed: sim.seed, day: sim.day, totalDays: sim.totalDays, time: sim.time, ended: sim.ended,
      paused: app.state.paused, speed: app.state.speed, view: app.state.view, moral: sim.moral, mode: sim.mode,
      replaying: app.state.replaying, recording: app.state.recording, journal: sim.journal.length, timeline: sim.timeline.length,
      selectedId: app.state.selectedId, ...st,
    };
  },
  pause() { app.state.paused = true; app.updateHUD(); },
  resume() { app.state.paused = false; app.updateHUD(); },
  setSpeed(n) { app.setSpeed(n); },
  advance(sec) {
    let left = sec; let guard = 0;
    while (left > 1e-9 && guard++ < 100000) {
      const d = Math.min(left, TICK * 30);
      sim.advance(d); left -= d;
      if (sim.ended) break;
      if (app.state.replaying && app.replayEndT && !app.replayHasResult && sim.time >= app.replayEndT + 0.0001) break;
    }
    return sim.time;
  },
  advanceDays(days) { return api.advance(days * DAY_LEN); },
  setMap(id) { app.switchMap(id); },
  reset(cfg) { app.resetSim(cfg); },
  newSeed(sd) { return app.newSeed(sd); },
  select(id) { app.openPerson(id); },
  closePerson() { app.closePerson(); },
  openSettings(tab) { app.openSettings(tab); },
  openSaved() { app.openSaved(); },
  closeModals() { app.closeModals(); },
  setMoral(v) { sim.act('moral', { value: !!v }); app.state.moral = sim.moral; app.updateHUD(); },
  trigger(id) { app.doIntervention2('event', { id }); },
  intervention(name, arg) { app.doIntervention(name, arg); },
  mission(cfg) { sim.act('mission', cfg); app.updateHUD(); },
  editPerson(id, patch) { sim.editPerson(id, patch); },
  groupBatch(cfg) { return sim.applyGroupBatch(cfg); },
  persons() { return sim.people.map(p => ({ id: p.id, name: p.name, nick: p.nick, job: p.job, role: p.role, alive: p.alive, stateText: p.stateText, floor: p.floor, injured: !!p.injured, held: !!p.held, revealed: p.revealed })); },
  journal() { return sim.journal.slice(-60).map(e => ({ day: e.day, kind: e.kind, text: e.text, personId: e.personId })); },
  turningPoints() { return sim.turningPoints.slice(); },
  missions() { return sim.missions.map(m => ({ ...m })); },
  timeline() { return sim.timeline.map(e => ({ ...e })); },
  records() { return app.records.map(r => ({ id: r.id, title: r.title, mapId: r.mapId, seed: r.seed, result: r.result, timeline: r.timeline.length, duration: r.duration })); },
  saveRecord() { return app.saveExperiment(false); },
  startReplay(id) { return app.startReplay(id); },
  stopReplay() { app.stopReplay(); },
  toggleRec() { return app.toggleRecording(); },
  startRec() { return app.startRecording(); },
  stopRec() { app.stopRecording(); },
  runConnTest() { return app.runConnTest(); },
  setView(v) { app.setView(v); },
  render() { renderer.render(sim, { selectedId: app.state.selectedId, recording: app.state.recording, recSec: app.state.recSec }); },
  report() { return sim.ended ? sim.buildReport() : null; },
};
window.__simlab = api;

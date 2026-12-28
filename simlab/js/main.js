// 드카 시뮬연구소 v1.1 — 부트스트랩 & 테스트 API
import { Sim } from './sim-core.js';
import { Renderer } from './render.js';
import { Renderer3D } from './render3d.js';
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
const r3d = new Renderer3D(document.getElementById('cv3d'));
const llm = new LLM();
const app = new App({ sim, llm, renderer, r3d });
app.start();

const api = {
  version: APP_VER,
  app, sim, llm, renderer, r3d,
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
  render() {
    const ui = { selectedId: app.state.selectedId, recording: app.state.recording, recSec: app.state.recSec };
    if (app.renderMode === '3d' && r3d.ok) r3d.render(sim, ui); else renderer.render(sim, ui);
  },
  // ---- v1.1 3D API ----
  setRenderMode(m) { app.setRenderMode(m); return app.renderMode; },
  renderMode() { return app.renderMode; },
  cam() { return r3d.camState(); },
  setCam(name) { app.setCameraPreset(name); },
  camReset() { app.resetCamera(); },
  toggleLabels(force) { const on = r3d.toggleLabels(force); const b = document.getElementById('btnLabels'); if (b) b.classList.toggle('on', on); return on; },
  setFollow(v) { r3d.setFollow(v); const b = document.getElementById('btnFollow'); if (b) b.classList.toggle('on', !!v); return r3d.follow; },
  orbit(theta, phi, dist) { if (theta != null) r3d.sph.theta = theta; if (phi != null) r3d.sph.phi = Math.max(0.16, Math.min(1.46, phi)); if (dist != null) r3d.sph.dist = Math.max(r3d.limits.minDist, Math.min(r3d.limits.maxDist, dist)); r3d._goal = null; },
  pickAt(sx, sy) { return r3d.ok ? r3d.pick(sx, sy) : null; },
  raycastAt(sx, sy) { return r3d.ok ? r3d.raycastPick(sx, sy) : null; },
  screenOf(id) {
    const p = r3d.pos.get(id); if (!p || !r3d.ok) return null;
    const v = r3d._v.set(p[0], p[1] + 0.5, p[2]).project(r3d.cam);
    return { x: (v.x * 0.5 + 0.5) * r3d.cw, y: (-v.y * 0.5 + 0.5) * r3d.ch, front: v.z < 1 };
  },
  report() { return sim.ended ? sim.buildReport() : null; },
};
window.__simlab = api;

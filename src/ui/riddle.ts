// Flaschenpost-Dialog: Brief mit zwei Chemie-Hinweisen. Die Antwort ist ein Feld der Seekarte.
import type { Riddle } from '../game/riddles';
import { checkRiddle } from '../game/riddles';

export class RiddleDialog {
  readonly el: HTMLElement;
  private rd: Riddle | null = null;
  isOpen = false;
  /** gelöst (peeked = Lösung nachgeschlagen) */
  onSolved?: (rd: Riddle, firstTry: boolean) => void;
  onChange?: () => void;

  constructor(host: HTMLElement) {
    this.el = document.createElement('section');
    this.el.className = 'riddle';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Flaschenpost');
    host.appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.close(); });
  }

  open(rd: Riddle) {
    this.rd = rd;
    this.isOpen = true;
    this.el.hidden = false;
    this.render();
  }
  close() { this.isOpen = false; this.el.hidden = true; this.rd = null; }

  private render(msg = '', ok = false) {
    const rd = this.rd!;
    const solved = rd.solved;
    this.el.innerHTML = `
      <div class="rd-paper">
        <button class="rd-x" type="button" aria-label="Schliessen">✕</button>
        <h3>Flaschenpost</h3>
        <p class="rd-story">${rd.story}</p>
        <ol class="rd-clues">
          <li><b>Spalte (A–T)</b>${rd.col.text}</li>
          <li><b>Zeile (1–20)</b>${rd.row.text}</li>
        </ol>
        ${solved ? `<p class="rd-solved">Lösung: <b>${rd.cell}</b> – die Kiste liegt in diesem Feld. Kurs über die Seekarte (M).</p>
          <p class="rd-explain">${rd.col.explain}<br>${rd.row.explain}</p>`
        : `<form class="rd-form" autocomplete="off"><input maxlength="4" placeholder="Feld, z. B. D17" aria-label="Lösung: Feld"><button class="btn-brass" type="submit">Prüfen</button></form>`}
        <p class="rd-msg ${ok ? 'ok' : ''}" ${msg ? '' : 'hidden'}>${msg}</p>
        <div class="rd-actions">
          ${!solved && rd.tries >= 2 ? '<button class="btn-ghost rd-peek" type="button">Lösung nachschlagen (keine Rätsel-EP)</button>' : ''}
          <button class="btn-ghost rd-later" type="button">${solved ? 'Schliessen' : 'Später lösen'}</button>
        </div>
        <p class="rd-note">Tipp: Rätsel bleiben in der Auftragsliste links, bis du die Kiste gehoben hast.</p>
      </div>`;
    this.el.querySelector('.rd-x')!.addEventListener('click', () => this.close());
    this.el.querySelector('.rd-later')!.addEventListener('click', () => this.close());
    this.el.querySelector('.rd-peek')?.addEventListener('click', () => {
      rd.solved = true; rd.peeked = true;
      this.onSolved?.(rd, false);
      this.onChange?.();
      this.render('Hier die Erklärung – beim nächsten Rätsel klappt es selbst.', true);
    });
    const form = this.el.querySelector('form');
    const input = this.el.querySelector('input');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = checkRiddle(rd, input!.value);
      if (res.ok) {
        const first = rd.tries === 0;
        rd.solved = true;
        this.onSolved?.(rd, first);
        this.onChange?.();
        this.render(`${first ? 'Auf Anhieb richtig! ' : ''}${res.msg}`, true);
      } else {
        if (/^\s*[A-Za-z]\s*-?\s*\d/.test(input!.value)) rd.tries++;
        this.onChange?.();
        this.render(res.msg);
        const i2 = this.el.querySelector('input');
        if (i2) { i2.value = input!.value; i2.focus(); }
      }
    });
    setTimeout(() => input?.focus(), 50);
  }
}

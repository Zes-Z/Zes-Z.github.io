const stylesheet = new URL('./zes-player.css', import.meta.url).href;
const fallbackCover = new URL('../public/record.svg', import.meta.url).href;
const icons = {
  play: '<path d="m8 5 12 7-12 7z"/>', pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  previous: '<path d="M6 5v14M19 5 8 12l11 7z"/>', next: '<path d="M18 5v14M5 5l11 7-11 7z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
const text = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time = (seconds) => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';
const labels = {
  zh: {play:'播放',pause:'暂停',empty:'暂无歌曲',loading:'正在读取歌单…',instrumental:'纯音乐 · 暂无歌词',locked:'已锁定当前样式',unlocked:'已解锁样式',failed:'音频加载失败，请切换歌曲',modes:'播放模式',sequential:'顺序播放',shuffle:'随机播放',repeat:'单曲循环',previous:'上一首',next:'下一首',lists:'选择歌单',volume:'音量',back:'返回',tracks:'歌曲',lock:'锁定当前样式',lockMini:'收起并锁定',unlock:'解锁样式',open:'展开播放器',close:'收起播放器',error:'歌单加载失败',seek:'播放进度',demo:'演示字幕 · 非原曲歌词'},
  en: {play:'Play',pause:'Pause',empty:'No tracks',loading:'Loading playlists…',instrumental:'Instrumental · No lyrics',locked:'Style locked',unlocked:'Style unlocked',failed:'Audio unavailable. Try another track.',modes:'Playback mode',sequential:'In order',shuffle:'Shuffle',repeat:'Repeat one',previous:'Previous track',next:'Next track',lists:'Playlists',volume:'Volume',back:'Back',tracks:'Tracks',lock:'Lock style',lockMini:'Collapse and lock',unlock:'Unlock style',open:'Expand player',close:'Collapse player',error:'Could not load playlists',seek:'Seek',demo:'Demo captions · Not song lyrics'},
  ja: {play:'再生',pause:'一時停止',empty:'曲がありません',loading:'プレイリストを読み込み中…',instrumental:'インストゥルメンタル · 歌詞なし',locked:'表示を固定しました',unlocked:'固定を解除しました',failed:'音声を読み込めません。別の曲を選択してください。',modes:'再生モード',sequential:'順番に再生',shuffle:'シャッフル',repeat:'1曲リピート',previous:'前の曲',next:'次の曲',lists:'プレイリスト',volume:'音量',back:'戻る',tracks:'曲',lock:'表示を固定',lockMini:'閉じて固定',unlock:'固定を解除',open:'プレイヤーを展開',close:'プレイヤーを閉じる',error:'プレイリストを読み込めません',seek:'再生位置',demo:'デモ字幕 · 実際の歌詞ではありません'},
};

/** A standalone player: instantiate once and preserve this element across navigation. */
export class ZesPlayer extends HTMLElement {
  static observedAttributes = ['lang'];
  constructor() {
    super();
    this.attachShadow({mode:'open'});
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.playlists = [];
    this.listIndex = 0;
    this.trackIndex = 0;
    this.mode = 'sequential';
    this.locked = false;
    this.lyrics = [];
    this.trackGeneration = 0;
    this.storageKey = this.getAttribute('storage-key') || 'zesplayer:v1';
  }
  get strings() { return labels[this.getAttribute('lang')] ?? labels.zh; }
  get tracks() { return this.playlists[this.listIndex]?.tracks ?? []; }
  get track() { return this.tracks[this.trackIndex]; }
  get expanded() { return this.hasAttribute('expanded'); }
  connectedCallback() {
    if (this.ready) return;
    this.ready = true;
    this.abort = new AbortController();
    this.render();
    this.bind();
    this.loadPlaylists();
  }
  // A DOM move (e.g. Astro persist) must not destroy a playing audio instance.
  disconnectedCallback() {
    queueMicrotask(() => { if (!this.isConnected) this.destroy(); });
  }
  attributeChangedCallback() { if (this.ready) { this.updateTrackLabels(); this.updatePlayback(); } }
  render() {
    this.shadowRoot.innerHTML = `<link rel="stylesheet" href="${stylesheet}">
      <div class="shell"><div class="surface"></div>
      <div class="info" tabindex="0" aria-label="Music information">
        <span class="title"><span data-title>${this.strings.loading}</span><span class="artist" data-artist></span></span>
        <div class="lyric" data-lyric></div>
        <div class="timeline"><span class="time" data-time>0:00 / 0:00</span><input class="seek" type="range" min="0" max="1000" value="0" aria-label="${this.strings.seek}"><button class="skip" data-previous type="button" aria-label="${this.strings.previous}">${svg('previous')}</button><button class="skip" data-next type="button" aria-label="${this.strings.next}">${svg('next')}</button></div>
      </div>
      <button class="disc" type="button" aria-label="${this.strings.play}" aria-pressed="false">
        <span class="art"><img alt="" src="${fallbackCover}"></span>
        <span class="disc-control">${svg('play')}</span>
        <span class="lock-mark" hidden>${svg('lock')}</span>
      </button></div><div class="notice" role="status" hidden></div>
      <div class="menu" role="menu" aria-label="Player menu" hidden></div>`;
    this.$ = (selector) => this.shadowRoot.querySelector(selector);
  }
  listen(target, event, fn, options = {}) { target.addEventListener(event, fn, { ...options, signal:this.abort.signal }); }
  bind() {
    this.listen(this, 'pointerenter', (event) => { if (event.pointerType !== 'touch') this.expand(true); });
    this.listen(this, 'pointerleave', (event) => { if (event.pointerType === 'touch') return; clearTimeout(this.leaveTimer); this.leaveTimer = setTimeout(() => { if (this.$('.menu').hidden) this.expand(false); }, 320); });
    this.listen(this, 'focusin', () => { if (this.$('.disc').matches(':focus-visible') || this.$('.info').matches(':focus-visible')) this.expand(true); });
    this.listen(this, 'focusout', () => setTimeout(() => { if (!this.shadowRoot.activeElement && !this.matches(':hover') && this.$('.menu').hidden) this.expand(false); }, 0));
    this.listen(this.$('.disc'), 'click', () => {
      if (this.suppressClick) { this.suppressClick = false; return; }
      this.togglePlayback();
    });
    this.listen(this.$('.disc'), 'contextmenu', (event) => { event.preventDefault(); if (!this.longFired && !this.touchStart) this.toggleLock(); });
    this.listen(this.$('.info'), 'contextmenu', (event) => { event.preventDefault(); if (!this.longFired && !this.touchStart) this.openMenu(event.clientX,event.clientY); });
    this.listen(this.$('[data-previous]'), 'click', () => this.previous());
    this.listen(this.$('[data-next]'), 'click', () => this.next());
    this.listen(this.$('.seek'), 'input', (event) => {
      const fraction = Number(event.target.value) / 1000;
      if (Number.isFinite(this.audio.duration)) this.audio.currentTime = fraction * this.audio.duration;
      this.updateProgress();
    });
    this.listen(this.$('.art img'), 'error', (event) => { if (event.target.src !== fallbackCover) event.target.src = fallbackCover; });
    for (const target of [this.$('.disc'), this.$('.info')]) {
      this.listen(target, 'pointerdown', (event) => {
        if (event.pointerType === 'mouse' || event.target.closest('input, button') || event.button !== 0) return;
        this.touchStart = {x:event.clientX,y:event.clientY,disc:target === this.$('.disc')};
        this.longFired = false;
        clearTimeout(this.pressTimer);
        this.pressTimer = setTimeout(() => {
          this.longFired = true; this.suppressClick = true;
          if (this.touchStart.disc) this.toggleLock(); else this.openMenu(event.clientX,event.clientY);
        }, 550);
      });
    }
    this.listen(this.shadowRoot, 'pointermove', (event) => {
      if (!this.touchStart) return;
      if (Math.hypot(event.clientX-this.touchStart.x,event.clientY-this.touchStart.y)>9) clearTimeout(this.pressTimer);
    });
    this.listen(window, 'pointerup', (event) => {
      clearTimeout(this.pressTimer);
      if (!this.touchStart) return;
      const dx=event.clientX-this.touchStart.x, dy=event.clientY-this.touchStart.y;
      if (!this.longFired && Math.abs(dx)>28 && Math.abs(dx)>Math.abs(dy)) { this.suppressClick=true; this.expand(dx<0); }
      this.touchStart=null;
      setTimeout(() => {this.suppressClick=false;this.longFired=false;},400);
    });
    this.listen(window, 'pointercancel', () => {clearTimeout(this.pressTimer);this.touchStart=null;});
    this.listen(document, 'pointerdown', (event) => { if (!event.composedPath().includes(this)) this.closeMenu(); });
    this.listen(window, 'keydown', (event) => {
      if (event.key === 'Escape') {this.closeMenu();if (!this.locked) this.expand(false);}
    });
    this.listen(window, 'resize', () => this.closeMenu());
    this.listen(this.audio,'play',()=>this.updatePlayback());
    this.listen(this.audio,'pause',()=>{this.updatePlayback();this.save();});
    this.listen(this.audio,'timeupdate',()=>{this.updateProgress();if (!this.lastSaved || Date.now()-this.lastSaved>4000){this.save();this.lastSaved=Date.now();}});
    this.listen(this.audio,'durationchange',()=>this.updateProgress());
    this.listen(this.audio,'ended',()=>this.next(true));
    this.listen(this.audio,'error',()=>this.notify(this.strings.failed));
    this.listen(window,'pagehide',()=>this.save());
    this.listen(this.$('.menu'),'click',(event)=>this.menuAction(event));
    this.listen(this.$('.menu'),'keydown',(event)=>{
      if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
      const items=[...this.$('.menu').querySelectorAll('button,input')];
      const i=items.indexOf(this.shadowRoot.activeElement);
      const n=event.key==='Home'?0:event.key==='End'?items.length-1:(i+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
      items[n]?.focus();event.preventDefault();
    });
  }
  expand(value) {clearTimeout(this.leaveTimer);if (!this.locked) {this.toggleAttribute('expanded', value);this.save();}}
  toggleLock() {this.locked=!this.locked;this.$('.lock-mark').hidden=!this.locked;this.notify(this.locked?this.strings.locked:this.strings.unlocked);this.save();}
  notify(message) {clearTimeout(this.noticeTimer);this.$('.notice').textContent=message;this.$('.notice').hidden=false;this.noticeTimer=setTimeout(()=>this.$('.notice').hidden=true,2300);}
  async loadPlaylists() {
    try {
      this.manifestURL = new URL(this.getAttribute('src') || '/music/data.json', document.baseURI);
      const response = await fetch(this.manifestURL, { signal:this.abort.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      this.playlists = (data.playlists ?? []).filter((list)=>Array.isArray(list.tracks)&&list.tracks.length);
      if (!this.playlists.length) {this.$('[data-title]').textContent=this.strings.empty;return;}
      let saved={};try {saved=JSON.parse(localStorage.getItem(this.storageKey)||'{}');}catch{}
      const list=this.playlists.findIndex((p)=>p.id===saved.playlist);
      this.listIndex=list<0?0:list;
      const track=this.tracks.findIndex((t)=>t.id===saved.track);
      this.trackIndex=track<0?0:track;
      this.mode=['sequential','shuffle','repeat'].includes(saved.mode)?saved.mode:'sequential';
      this.locked=Boolean(saved.locked);
      this.toggleAttribute('expanded',this.locked?Boolean(saved.expanded):this.matches(':hover'));
      this.$('.lock-mark').hidden=!this.locked;
      await this.loadTrack(false,Number(saved.time)||0);
    } catch(error) {if(error.name!=='AbortError'){this.$('[data-title]').textContent=this.strings.error;this.notify(this.strings.error);}}
  }
  resolve(path) {return path?new URL(path,this.manifestURL).href:'';}
  async loadTrack(autoplay=false, resume=0) {
    if (!this.track) return;
    const generation=++this.trackGeneration;
    this.lyricAbort?.abort();this.lyricAbort=new AbortController();
    this.audio.pause();this.audio.src=this.resolve(this.track.url);
    this.lyrics=[];this.updateTrackLabels();this.updateProgress();
    this.$('.art img').src=this.resolve(this.track.cover)||fallbackCover;
    if(resume>0)this.audio.addEventListener('loadedmetadata',()=>{if(generation===this.trackGeneration)this.audio.currentTime=Math.min(resume,this.audio.duration||resume);},{once:true});
    if(this.track.lrc){
      fetch(this.resolve(this.track.lrc),{signal:this.lyricAbort.signal}).then((r)=>{if(!r.ok)throw new Error('LRC unavailable');return r.text();}).then((value)=>{if(generation===this.trackGeneration){this.lyrics=this.parseLrc(value);this.updateProgress();}}).catch(()=>{});
    }
    this.dispatchEvent(new CustomEvent('zesplayer:trackchange',{detail:{track:this.track},bubbles:true,composed:true}));
    this.save();if(autoplay)await this.play();
  }
  parseLrc(source) {
    let offset=Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
    const entries=[];
    for(const line of source.split(/\r?\n/)){
      const stamps=[...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      const content=line.replace(/\[[^\]]*\]/g,'').trim();
      for(const stamp of stamps)entries.push({at:Number(stamp[1])*60+Number(stamp[2])+offset, text:content});
    }
    const merged=[];
    for(const entry of entries.sort((a,b)=>a.at-b.at)){
      if(merged.at(-1)?.at===entry.at)merged.at(-1).text+=` / ${entry.text}`;else merged.push(entry);
    }
    return merged;
  }
  async play() {if(!this.track)return;try{await this.audio.play();}catch(error){if(error.name!=='AbortError')this.notify(this.strings.failed);}}
  togglePlayback() {if(this.audio.paused)this.play();else this.audio.pause();}
  next(ended=false) {
    if(!this.tracks.length)return;
    if(ended && this.mode==='repeat'){this.audio.currentTime=0;this.play();return;}
    let index=this.trackIndex+1;
    if(this.mode==='shuffle'&&this.tracks.length>1){index=Math.floor(Math.random()*(this.tracks.length-1));if(index>=this.trackIndex)index++;}
    if(index>=this.tracks.length){if(ended){this.audio.currentTime=0;this.save();return;}index=0;}
    this.trackIndex=index;this.loadTrack(true);
  }
  previous(){if(!this.tracks.length)return;this.trackIndex=(this.trackIndex-1+this.tracks.length)%this.tracks.length;this.loadTrack(true);}
  updateTrackLabels(){if(!this.$)return;this.$('[data-title]').textContent=this.track?.title||this.strings.empty;this.$('[data-artist]').textContent=this.track?.artist?` · ${this.track.artist}`:'';this.$('.seek').setAttribute('aria-label',this.strings.seek);this.$('[data-previous]').setAttribute('aria-label',this.strings.previous);this.$('[data-next]').setAttribute('aria-label',this.strings.next);this.updateProgress();}
  updatePlayback(){this.toggleAttribute('playing',!this.audio.paused);this.$('.disc-control').innerHTML=svg(this.audio.paused?'play':'pause');this.$('.disc').setAttribute('aria-label',this.audio.paused?this.strings.play:this.strings.pause);this.$('.disc').setAttribute('aria-pressed',String(!this.audio.paused));}
  updateProgress(){
    if(!this.$)return;
    const fraction=Number.isFinite(this.audio.duration)&&this.audio.duration>0?this.audio.currentTime/this.audio.duration:0;
    this.$('.seek').value=String(Math.round(fraction*1000));this.$('.seek').style.setProperty('--progress',`${fraction*100}%`);
    this.$('[data-time]').textContent=`${time(this.audio.currentTime)} / ${time(this.audio.duration)}`;
    this.$('.seek').setAttribute('aria-valuetext',`${time(this.audio.currentTime)} / ${time(this.audio.duration)}`);
    const line=this.lyrics.findLast((item)=>item.at<=this.audio.currentTime);
    const lyric=this.$('[data-lyric]');
    if(line?.text) { lyric.textContent=line.text; lyric.removeAttribute('aria-label'); }
    else { lyric.innerHTML=svg('music'); lyric.setAttribute('aria-label',this.strings.instrumental); }
    this.$('[data-lyric]').title=this.track?.demoCaptions?this.strings.demo:'';
  }
  save(){if(!this.track)return;try{localStorage.setItem(this.storageKey,JSON.stringify({playlist:this.playlists[this.listIndex].id,track:this.track.id,time:this.audio.currentTime,mode:this.mode,locked:this.locked,expanded:this.expanded}));}catch{}}
  openMenu(x,y,view='main') {
    clearTimeout(this.leaveTimer);this.menuView=view;
    const s=this.strings;
    const button=(label,action,extra='')=>`<button type="button" ${extra.includes('role=') ? '' : 'role="menuitem"'} data-action="${action}" ${extra}>${text(label)}</button>`;
    let html='';
    if(view==='main'){
      html=`<div class="menu-heading">${s.modes}</div>`+['sequential','shuffle','repeat'].map((mode)=>button(s[mode],`mode:${mode}`,`role="menuitemradio" aria-checked="${this.mode===mode}"`)).join('');
      html+=`<div class="separator"></div>${button(s.lists+' ›','lists')}${button(this.locked?s.unlock:s.lock,'lock')}${button(s.lockMini,'lock-mini')}`;
      if(this.track?.source)html+=`<a class="credit" href="${text(this.track.source)}" target="_blank" rel="noopener noreferrer">${text(this.track.credit||this.track.artist)} ↗</a>`;
    }else if(view==='lists'){
      html=button('‹ '+s.back,'back')+this.playlists.map((list,index)=>button(list.title,`list:${index}`,`aria-checked="${this.listIndex===index}"`)).join('');
    }else if(view.startsWith('tracks:')){
      const n=Number(view.split(':')[1]);
      html=button('‹ '+s.lists,'lists')+`<div class="menu-heading">${text(this.playlists[n].title)}</div>`+this.playlists[n].tracks.map((track,index)=>button(`${track.title} · ${track.artist}`,`track:${n}:${index}`,`aria-checked="${n===this.listIndex&&index===this.trackIndex}"`)).join('');
    }
    this.$('.menu').innerHTML=html;this.$('.menu').hidden=false;
    const rect=this.$('.menu').getBoundingClientRect();
    this.menuPoint={x,y};
    this.$('.menu').style.left=`${Math.max(8,Math.min(x,window.innerWidth-rect.width-8))}px`;
    this.$('.menu').style.top=`${Math.max(8,Math.min(y-rect.height,window.innerHeight-rect.height-8))}px`;
    this.$('.menu button')?.focus({preventScroll:true});
  }
  menuAction(event){
    const action=event.target.closest('button')?.dataset.action;if(!action)return;
    const [kind,a,b]=action.split(':');const {x,y}=this.menuPoint;
    if(kind==='lists'){this.openMenu(x,y,'lists');return;}
    if(kind==='list'){this.openMenu(x,y,`tracks:${a}`);return;}
    if(kind==='back'){this.openMenu(x,y);return;}
    if(kind==='mode'){this.mode=a;this.save();this.openMenu(x,y);return;}
    if(kind==='track'){this.listIndex=Number(a);this.trackIndex=Number(b);this.loadTrack(true);}
    if(kind==='lock-mini'){this.locked=false;this.expand(false);this.toggleLock();}
    if(kind==='lock')this.toggleLock();
    this.closeMenu();
  }
  closeMenu(){if(!this.$||this.$('.menu').hidden)return;this.$('.menu').hidden=true;if(!this.matches(':hover'))this.expand(false);}
  destroy(){this.audio.pause();this.abort.abort();this.lyricAbort?.abort();clearTimeout(this.leaveTimer);clearTimeout(this.pressTimer);clearTimeout(this.noticeTimer);this.ready=false;}
}
if(!customElements.get('zes-player'))customElements.define('zes-player',ZesPlayer);

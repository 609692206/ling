class LingSonglist {
  constructor() {
    this.songs = [];
    this.filteredSongs = [];
  }

  /**
   * 加载歌曲数据。您可以将 songs.json 替换为自己的 703 首歌曲文件。
   */
  async loadSongs() {
    try {
      const resp = await fetch('songs.json');
      this.songs = await resp.json();
    } catch (err) {
      console.error('加载歌曲失败', err);
      this.songs = [];
    }
    // 统一字段、填充首字母等
    this.normalizeSongs();
    this.filteredSongs = [...this.songs];
  }

  /**
   * 统一歌曲字段，将 singer/artist/author 合并为 singer，并保证 title 和 singer 不为空字符串。
   */
  normalizeSongs() {
    const norm = (v) => (v || '').toString().trim();
    this.songs = (this.songs || []).map((s) => {
      const title = norm(s.title);
      const singer = norm(s.singer || s.artist || s.author);
      const style = norm(s.style);
      const album = norm(s.album);
      const year = norm(s.year);
      const url = norm(s.url);
      const initial = title ? title[0].toUpperCase() : '';
      return { ...s, title, singer, style, album, year, url, initial };
    });
  }

  /**
   * 渲染歌曲列表。
   */
  renderSongList() {
    const container = document.getElementById('song-list');
    if (!container) return;
    const rows = (this.filteredSongs || []).map((s) => {
      const title = s.title || '';
      const singer = s.singer || '';
      return `<div class="song-row"><span class="title">${title}</span><span class="singer">${singer}</span></div>`;
    }).join('');
    container.innerHTML = rows;
  }

  /**
   * 将歌曲对象统一转换为扁平对象，确保所有字段存在。
   */
  toPlainSong(s) {
    return {
      title: s.title || '',
      singer: s.singer || '',
      style: s.style || '',
      initial: s.initial || '',
      album: s.album || '',
      year: s.year || '',
      url: s.url || ''
    };
  }

  /**
   * 将数据转换为 CSV 字符串。
   */
  toCSV(rows) {
    const header = ['title', 'singer', 'style', 'initial', 'album', 'year', 'url'];
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    rows.forEach((r) => {
      lines.push(header.map((k) => esc(r[k] || '')).join(','));
    });
    return lines.join('\n');
  }

  /**
   * 复制当前筛选或全部歌曲到剪贴板。format 支持 json 或 csv。
   */
  async copySongs({ format = 'json' } = {}) {
    const plain = (this.filteredSongs || []).map((s) => this.toPlainSong(s));
    let text;
    if (format === 'json') {
      text = JSON.stringify(plain, null, 2);
    } else if (format === 'csv') {
      text = this.toCSV(plain);
    } else {
      text = plain.map((s) => `${s.title} — ${s.singer}`).join('\n');
    }
    // 写入剪贴板
    try {
      await navigator.clipboard.writeText(text);
      alert('已复制到剪贴板');
    } catch (err) {
      console.warn('写剪贴板失败，尝试备用方案');
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
      alert('已复制到剪贴板');
    }
  }

  /**
   * 生成缺失歌手的报告。返回缺失的索引和标题列表。
   */
  auditMissingAuthors() {
    const issues = [];
    (this.songs || []).forEach((s, idx) => {
      if (!s.singer) {
        issues.push({ idx, title: s.title });
      }
    });
    return issues;
  }

  /**
   * 使用 MusicBrainz 查找歌手（返回首个结果）。
   * 由于存在跨域限制，此函数可能需要在后端或代理上运行。
   */
  async fetchAuthorByTitle(title) {
    if (!title) return null;
    const query = encodeURIComponent(title);
    const url = `https://musicbrainz.org/ws/2/recording?query=${query}&fmt=json&limit=1`;
    try {
      const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!resp.ok) return null;
      const data = await resp.json();
      const first = data.recordings && data.recordings[0];
      const credit = first && first['artist-credit'] && first['artist-credit'][0] && first['artist-credit'][0].name;
      return credit || null;
    } catch (err) {
      console.error('查询歌手失败', err);
      return null;
    }
  }

  /**
   * 自动填充缺失的歌手信息。默认仅处理缺失者。
   * 由于调用外部 API 速度较慢，请根据需要控制请求频率。
   */
  async autofillAuthors({ onlyUnknown = true } = {}) {
    const updates = [];
    for (const s of this.songs) {
      if (onlyUnknown && s.singer) continue;
      const name = await this.fetchAuthorByTitle(s.title);
      if (name) {
        s.singer = name;
        updates.push({ title: s.title, singer: name });
      }
      // 避免请求过快
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    this.filteredSongs = [...this.songs];
    this.renderSongList();
    return updates;
  }
}

// 应用初始化
const app = new LingSonglist();
app.loadSongs().then(() => {
  app.renderSongList();
  document.getElementById('btnCopyJson').addEventListener('click', () => {
    app.copySongs({ format: 'json' });
  });
  document.getElementById('btnCopyCsv').addEventListener('click', () => {
    app.copySongs({ format: 'csv' });
  });
});
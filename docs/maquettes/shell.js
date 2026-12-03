// Builds the shared app shell (mat-sidenav + mat-toolbar) around each
// <div class="shell" data-active="..." data-title="..."> so pages only hold screen content.
(function () {
  const NAV = [
    ['accueil', 'home', 'Accueil'],
    ['demande', 'add_circle', 'Nouvelle demande'],
    ['question', 'forum', 'Question libre'],
    ['groupes', 'groups', 'Groupes'],
    ['supports', 'library_books', 'Supports de cours'],
  ];

  function buildShell(shell) {
    const active = shell.dataset.active;
    const content = document.createElement('div');
    content.className = 'content';
    content.setAttribute('data-mat', 'router-outlet');
    while (shell.firstChild) content.appendChild(shell.firstChild);

    const nav = NAV.map(([key, icon, label]) =>
      `<a class="nav-item${key === active ? ' active' : ''}" data-mat="a[mat-list-item]">` +
      `<span class="mi">${icon}</span>${label}</a>`).join('');

    shell.innerHTML =
      `<nav class="sidenav" data-mat="mat-sidenav">` +
      `<div class="brand"><div class="brand-name">Tandem<span class="dot">.</span></div>` +
      `<div class="brand-sub">Copilote pédagogique</div></div>` +
      `<div class="list" data-mat="mat-nav-list">${nav}</div>` +
      `<div class="grow"></div><div class="sidenav-footer">V1 · données fictives</div></nav>` +
      `<div class="main" data-mat="mat-sidenav-content">` +
      `<header class="toolbar" data-mat="mat-toolbar">` +
      `<button class="icon-btn" data-mat="mat-icon-button"><span class="mi">menu</span></button>` +
      `<span class="title">${shell.dataset.title || ''}</span><span class="spacer"></span>` +
      `<span class="who">Formateur Dev (démo)</span>` +
      `<button class="icon-btn" data-mat="mat-icon-button [matMenuTriggerFor]"><span class="mi">account_circle</span></button>` +
      `</header></div>`;
    shell.querySelector('.main').appendChild(content);
  }

  function setupAnnotations() {
    const button = document.querySelector('.toggle-annotations');
    if (!button) return;
    let on = false;
    try { on = localStorage.getItem('tandem-show-mat') === '1'; } catch (e) { /* storage unavailable */ }
    const apply = () => {
      document.body.classList.toggle('show-mat', on);
      button.textContent = on ? 'Masquer les composants' : 'Afficher les composants';
    };
    button.addEventListener('click', () => {
      on = !on;
      try { localStorage.setItem('tandem-show-mat', on ? '1' : '0'); } catch (e) { /* ignore */ }
      apply();
    });
    apply();
  }

  document.querySelectorAll('.shell').forEach(buildShell);
  setupAnnotations();
})();

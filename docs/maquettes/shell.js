// Builds the shared app shell (mat-sidenav + mat-toolbar) around each
// <div class="shell" data-active="..." data-title="..."> so pages only hold screen content.
// An <aside class="assistant"> inside the shell becomes the right-hand panel
// (mat-sidenav position="end"); without it, the shell shows the mat-fab that opens it.
(function () {
  const NAV = [
    ['accueil', 'Accueil'],
    ['demande', 'Nouvelle demande'],
    ['groupes', 'Groupes'],
    ['supports', 'Supports de cours'],
  ];

  function buildShell(shell) {
    const active = shell.dataset.active;
    const panel = shell.querySelector(':scope > .assistant');
    if (panel) panel.remove();

    const content = document.createElement('div');
    content.className = 'content';
    content.setAttribute('data-mat', 'router-outlet');
    while (shell.firstChild) content.appendChild(shell.firstChild);

    const nav = NAV.map(([key, label]) =>
      `<a class="nav-item${key === active ? ' active' : ''}" data-mat="a[mat-list-item]">${label}</a>`).join('');
    // data-back: child page (not in the nav) -> back arrow before the title.
    const back = shell.dataset.back
      ? `<button class="icon-btn" data-mat="mat-icon-button (retour : ${shell.dataset.back})" aria-label="Retour"><span class="mi">arrow_back</span></button>`
      : '';
    // data-menu="open": shows the account mat-menu.
    const menu = shell.dataset.menu === 'open'
      ? `<div class="account-menu" data-mat="mat-menu">` +
        `<div class="menu-header" data-mat="texte en tête du mat-menu">Camille Lambert</div>` +
        `<div class="option" data-mat="button mat-menu-item"><span class="mi">tune</span>Mes préférences</div>` +
        `<div class="option" data-mat="button mat-menu-item"><span class="mi">logout</span>Se déconnecter</div>` +
        `<div class="divider" data-mat="mat-divider"></div>` +
        `<div class="option danger" data-mat="button mat-menu-item"><span class="mi">person_remove</span>Supprimer mon profil</div></div>`
      : '';

    shell.innerHTML =
      `<nav class="sidenav" data-mat="mat-sidenav">` +
      `<div class="brand"><div class="brand-name">Tandem<span class="dot">.</span></div>` +
      `</div>` +
      `<div class="list" data-mat="mat-nav-list">${nav}</div>` +
      `<div class="grow"></div></nav>` +
      `<div class="main" data-mat="mat-sidenav-content">` +
      `<header class="toolbar" data-mat="mat-toolbar">` +
      back + `<span class="title">${shell.dataset.title || ''}</span><span class="spacer"></span>` +
      `<button class="icon-btn" data-mat="mat-icon-button [matMenuTriggerFor] matTooltip" aria-label="Mon compte" title="Mon compte"><span class="mi">account_circle</span></button>` +
      menu + `</header></div>`;
    shell.querySelector('.main').appendChild(content);

    if (panel) {
      shell.classList.add('with-panel');
      panel.setAttribute('data-mat', 'mat-sidenav position="end" mode="side"');
      shell.appendChild(panel);
    } else if (shell.dataset.fab !== 'none') {
      shell.insertAdjacentHTML('beforeend',
        `<button class="fab" data-mat="button mat-fab extended"><span class="mi">forum</span>Demander à Tandem</button>`);
    }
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

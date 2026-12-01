document.addEventListener('DOMContentLoaded', () => {
    
    /* --- 1. GESTION DU MENU BURGER (Mobile) --- */
    const burger = document.querySelector('.burger-menu');
    const nav = document.querySelector('.nav-links');
    const links = document.querySelectorAll('.nav-links li');

    if (burger) {
        burger.addEventListener('click', () => {
            const isOpen = nav.classList.toggle('active');
            // Change l'icône : Croix (✕) si ouvert, Burger (☰) si fermé
            burger.textContent = isOpen ? '✕' : '☰';
            burger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });

        // Ferme le menu quand on clique sur un lien
        links.forEach(link => {
            link.addEventListener('click', () => {
                nav.classList.remove('active');
                burger.textContent = '☰';
            });
        });
    }

    /* --- 2. GESTION DU MODE NUIT (Auto + Manuel) --- */
    const themeBtn = document.getElementById('theme-toggle');
    const body = document.body;

    // Fonctions utilitaires pour ne pas répéter le code
    const activerModeNuit = () => {
        body.classList.add('dark-mode');
        if(themeBtn) themeBtn.textContent = '☀️'; // Change l'icône en Soleil
    };

    const desactiverModeNuit = () => {
        body.classList.remove('dark-mode');
        if(themeBtn) themeBtn.textContent = '🌙'; // Change l'icône en Lune
    };

    // A. THÈME INITIAL : choix utilisateur > préférence système > sombre par défaut
    const themeSauvegarde = localStorage.getItem('theme-archipel');
    const prefereClair = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;

    if (themeSauvegarde === 'clair') {
        desactiverModeNuit();
    } else if (themeSauvegarde === 'sombre') {
        activerModeNuit();
    } else if (prefereClair) {
        desactiverModeNuit();
    } else {
        activerModeNuit();
    }

    // B. BASCULE MANUELLE (Au clic sur le bouton) 👆
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            if (body.classList.contains('dark-mode')) {
                desactiverModeNuit();
                localStorage.setItem('theme-archipel', 'clair');
            } else {
                activerModeNuit();
                localStorage.setItem('theme-archipel', 'sombre');
            }
        });
    }
    /* --- 3. GESTION DES ONGLETS PROGRAMME --- */
    const tabs = document.querySelectorAll('.tab-btn');
    const panels = document.querySelectorAll('.day-panel');

    if (tabs.length > 0) {
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // 1. Retirer la classe 'active' de tous les boutons et panneaux
                tabs.forEach(t => t.classList.remove('active'));
                panels.forEach(p => p.classList.remove('active'));

                // 2. Ajouter la classe 'active' au bouton cliqué
                tab.classList.add('active');

                // 3. Afficher le panneau correspondant (via data-tab)
                const targetId = tab.getAttribute('data-tab');
                document.getElementById(targetId).classList.add('active');
            });
        });
    }
});
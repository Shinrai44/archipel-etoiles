document.addEventListener('DOMContentLoaded', () => {
    
    /* --- 1. GESTION DU MENU BURGER (Mobile) --- */
    const burger = document.querySelector('.burger-menu');
    const nav = document.querySelector('.nav-links');
    const menuLinks = nav ? nav.querySelectorAll('a') : [];

    // Centralise l'état visuel et accessible du menu.
    const setMenu = (open) => {
        if (!burger || !nav) return;
        nav.classList.toggle('active', open);
        // Change l'icône : Croix (✕) si ouvert, Burger (☰) si fermé
        burger.textContent = open ? '✕' : '☰';
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };

    if (burger && nav) {
        setMenu(false);

        burger.addEventListener('click', () => {
            setMenu(!nav.classList.contains('active'));
        });

        // Ferme le menu uniquement sur activation d'un lien : le bouton thème
        // reste dans le menu sans le refermer.
        menuLinks.forEach(link => {
            link.addEventListener('click', () => {
                setMenu(false);

                const href = link.getAttribute('href');
                if (!href || href.charAt(0) !== '#') return;

                if (href === '#') {
                    requestAnimationFrame(() => {
                        window.scrollTo({ top: 0, behavior: 'auto' });
                        const main = document.getElementById('main');
                        if (main) main.focus({ preventScroll: true });
                    });
                    return;
                }

                const target = document.getElementById(href.slice(1));
                if (target) {
                    if (!target.hasAttribute('tabindex')) {
                        target.setAttribute('tabindex', '-1');
                    }
                    // Le défilement est assuré par l'ancre ; on ne le double pas.
                    requestAnimationFrame(() => target.focus({ preventScroll: true }));
                }
            });
        });

        // Échap ferme le menu ouvert et rend le focus au bouton d'ouverture.
        document.addEventListener('keydown', (event) => {
            if ((event.key === 'Escape' || event.key === 'Esc') && nav.classList.contains('active')) {
                setMenu(false);
                burger.focus({ preventScroll: true });
            }
        });

        // Évite qu'un menu mobile reste ouvert après passage en desktop.
        // Même requête que le breakpoint CSS (max-width: 768px) : le menu est
        // fermé dès que l'affichage mobile n'est plus celui appliqué.
        // C17 : ne pas échouer si l'API matchMedia est indisponible.
        const mobileQuery = typeof window.matchMedia === 'function'
            ? window.matchMedia('(max-width: 768px)')
            : null;
        const fermerHorsMobile = (event) => {
            if (!event.matches) setMenu(false);
        };
        if (mobileQuery) {
            if (mobileQuery.addEventListener) {
                mobileQuery.addEventListener('change', fermerHorsMobile);
            } else if (mobileQuery.addListener) {
                mobileQuery.addListener(fermerHorsMobile);
            }
        }
    }

    /* --- 2. GESTION DU MODE NUIT (Auto + Manuel) --- */
    const themeBtn = document.getElementById('theme-toggle');
    const body = document.body;

    // Fonctions utilitaires pour ne pas répéter le code.
    // L'icône et aria-pressed reflètent toujours le thème réellement affiché.
    const mettreAJourBoutonTheme = () => {
        if (!themeBtn) return;
        const sombre = body.classList.contains('dark-mode');
        themeBtn.textContent = sombre ? '☀️' : '🌙';
        themeBtn.setAttribute('aria-pressed', sombre ? 'true' : 'false');
    };

    const activerModeNuit = () => {
        body.classList.add('dark-mode');
        mettreAJourBoutonTheme();
    };

    const desactiverModeNuit = () => {
        body.classList.remove('dark-mode');
        mettreAJourBoutonTheme();
    };

    // A. THÈME INITIAL : le bootstrap inline de index.html a déjà appliqué
    // la préférence enregistrée ou la préférence système avant le premier rendu.
    // Ici, on synchronise uniquement l'état accessible C11.
    mettreAJourBoutonTheme();

    // B. BASCULE MANUELLE (Au clic sur le bouton) 👆
    // C17 : mémorise aussi le choix pour la session, afin qu'il reste prioritaire
    // sur la préférence système même si localStorage est indisponible.
    let choixManuelSession = null;

    const lireChoixTheme = () => {
        try {
            const choix = localStorage.getItem('theme-archipel');
            if (choix === 'clair' || choix === 'sombre') return choix;
        } catch (erreur) {
            // localStorage indisponible : on se rabat sur le choix de session.
        }
        return choixManuelSession;
    };

    const enregistrerTheme = (valeur) => {
        choixManuelSession = valeur;
        try {
            localStorage.setItem('theme-archipel', valeur);
        } catch (erreur) {
            // localStorage indisponible : le thème reste fonctionnel pour la session.
        }
    };

    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            if (body.classList.contains('dark-mode')) {
                desactiverModeNuit();
                enregistrerTheme('clair');
            } else {
                activerModeNuit();
                enregistrerTheme('sombre');
            }
        });
    }

    // C. SUIVI DE LA PRÉFÉRENCE SYSTÈME (C17)
    // Le bootstrap inline de index.html applique déjà le thème initial. Cet
    // écouteur ne réagit qu'aux changements ultérieurs et n'écrit jamais dans
    // localStorage : la préférence système n'est pas un choix manuel.
    const appliquerThemeSysteme = (sombre) => {
        if (sombre) {
            if (!body.classList.contains('dark-mode')) activerModeNuit();
        } else if (body.classList.contains('dark-mode')) {
            desactiverModeNuit();
        }
    };

    const surChangementThemeSysteme = (event) => {
        // Un choix manuel explicite (persistant ou de session) reste prioritaire.
        if (lireChoixTheme() !== null) return;
        appliquerThemeSysteme(event.matches);
    };

    if (typeof window.matchMedia === 'function') {
        const themeQuery = window.matchMedia('(prefers-color-scheme: dark)');
        if (themeQuery.addEventListener) {
            themeQuery.addEventListener('change', surChangementThemeSysteme);
        } else if (themeQuery.addListener) {
            themeQuery.addListener(surChangementThemeSysteme);
        }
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
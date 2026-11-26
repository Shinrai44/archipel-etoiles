document.addEventListener('DOMContentLoaded', () => {
    
    /* --- 1. GESTION DU MENU BURGER (Mobile) --- */
    const burger = document.querySelector('.burger-menu');
    const nav = document.querySelector('.nav-links');
    const links = document.querySelectorAll('.nav-links li');

    if (burger) {
        burger.addEventListener('click', () => {
            nav.classList.toggle('active');
            // Change l'icône : Croix (✕) si ouvert, Burger (☰) si fermé
            burger.textContent = nav.classList.contains('active') ? '✕' : '☰';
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

    // A. DÉTECTION AUTOMATIQUE DE L'HEURE 🕒
    const heureActuelle = new Date().getHours();
    
    // Si il est 18h ou plus (Soir) OU si il est moins de 7h (Matin)
    if (heureActuelle >= 18 || heureActuelle < 7) {
        activerModeNuit();
        console.log("Mode Nuit activé automatiquement (Il est " + heureActuelle + "h)");
    } else {
        // Optionnel : Forcer le mode jour si on est en journée
        desactiverModeNuit();
    }

    // B. BASCULE MANUELLE (Au clic sur le bouton) 👆
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            if (body.classList.contains('dark-mode')) {
                desactiverModeNuit();
            } else {
                activerModeNuit();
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
    /* --- 4. GESTION DU LOADING SCREEN --- */
    window.addEventListener('load', () => {
        const loader = document.getElementById('loader');
        const body = document.body; // On sélectionne le body

        // On attend 800ms pour profiter de l'animation
        setTimeout(() => {
            if(loader) {
                // 1. On cache le loader visuellement
                loader.classList.add('hidden');
                
                // 2. On "libère" le site (enlève le freeze)
                body.classList.remove('no-scroll');
            }
        }, 800); 
    });


    // 1. On cherche les éléments
    const downloadBtn = document.getElementById('download-btn');
    const modalDocs = document.getElementById('modal-docs');
    const closeModal = document.querySelector('.close-modal');

    // 2. TEST : Regarde dans la console (F12) si ces messages s'affichent
    if (!downloadBtn) console.error("ERREUR : Je ne trouve pas le bouton avec l'ID 'download-btn'");
    if (!modalDocs) console.error("ERREUR : Je ne trouve pas la fenêtre avec l'ID 'modal-docs'");

    // 3. Si tout est là, on active les clics
    if (downloadBtn && modalDocs) {
        
        downloadBtn.addEventListener('click', (e) => {
            e.preventDefault();
            console.log("Clic détecté ! J'ouvre la fenêtre.");
            modalDocs.classList.remove('hidden'); // On enlève la classe qui cache
        });

        if (closeModal) {
            closeModal.addEventListener('click', () => {
                modalDocs.classList.add('hidden'); // On remet la classe qui cache
            });
        }

        // Fermer en cliquant dehors
        modalDocs.addEventListener('click', (e) => {
            if (e.target === modalDocs) {
                modalDocs.classList.add('hidden');
            }
        });
    }
    /* --- AJOUT : ANIMATION AU CLIC SUR UN FICHIER --- */
    const fileCards = document.querySelectorAll('.file-card');

    if (fileCards.length > 0) {
        fileCards.forEach(card => {
            card.addEventListener('click', function() {
                // 1. On ajoute la classe qui lance l'animation CSS
                this.classList.add('is-downloading');

                // 2. On retire la classe après 800ms (la durée de l'animation dans le CSS)
                // Cela permet de rejouer l'animation si on reclique plus tard
                setTimeout(() => {
                    this.classList.remove('is-downloading');
                }, 800);
            });
        });
    }
    const track = document.querySelector(".carousel__track");
    const items = document.querySelectorAll(".carousel__item");
    const prevBtn = document.getElementById("prev");
    const nextBtn = document.getElementById("next");
    const carousel = document.querySelector(".carousel");

    let currentIndex = 0;
    const totalItems = items.length;
    const autoplayDelay = 4000; // 4 secondes
    let autoplayInterval;

    function updateCarousel() {
        const offset = -currentIndex * 100;
        track.style.transform = `translateX(${offset}%)`;

        items.forEach((item, index) => {
            item.classList.toggle("active", index === currentIndex);
        });
    }

    function startAutoplay() {
        autoplayInterval = setInterval(() => {
            currentIndex = (currentIndex + 1) % totalItems;
            updateCarousel();
        }, autoplayDelay);
    }

    function stopAutoplay() {
        clearInterval(autoplayInterval);
    }

    nextBtn.addEventListener("click", () => {
        stopAutoplay();
        currentIndex = (currentIndex + 1) % totalItems;
        updateCarousel();
        startAutoplay();
    });

    prevBtn.addEventListener("click", () => {
        stopAutoplay();
        currentIndex = (currentIndex - 1 + totalItems) % totalItems;
        updateCarousel();
        startAutoplay();
    });

    /* Pause au survol (desktop) */
    carousel.addEventListener("mouseenter", stopAutoplay);
    carousel.addEventListener("mouseleave", startAutoplay);

    /* Lancement automatique */
    updateCarousel();
    startAutoplay();

    // ⌨️ Navigation clavier
    document.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") next.click();
        if (e.key === "ArrowLeft") prev.click();
    });

    // 📱 Swipe mobile
    let startX = 0;
    
    carousel.addEventListener("touchstart", (e) => {
        startX = e.touches[0].clientX;
    });

    carousel.addEventListener("touchend", (e) => {
        const endX = e.changedTouches[0].clientX;
        const diff = startX - endX;

        if (Math.abs(diff) > 50) {
            if (diff > 0) {
                document.getElementById("next").click();
            } else {
                document.getElementById("prev").click();
            }
        }
    });
    
});
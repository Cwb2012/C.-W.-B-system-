
/* =========================================================
   C.W.B SYSTEM
   BLOC 1 — FONDATION DU MODULE FISCAL
   ========================================================= */

(function () {
  'use strict';

  // Création du module
  window.CWBTaxManagement = window.CWBTaxManagement || {};

  const TAX = window.CWBTaxManagement;

  // -------------------------------------------------------
  // 1. CONFIGURATION GÉNÉRALE
  // -------------------------------------------------------

  TAX.CONFIG = {
    VAT_RATE: 18,
    VAT_DUE_DAY: 15,
    CORPORATE_TAX_RATE: 30,

    CEO_ROLE_ID: 1,
    ACCOUNTANT_ROLE_ID: 5,

    CURRENCY: 'BIF',

    TABLES: {
      documents: 'cwb_tax_documents',
      periods: 'cwb_tax_periods',
      payments: 'cwb_tax_payments',
      notifications: 'cwb_tax_notifications'
    }
  };

  // -------------------------------------------------------
  // 2. ÉTAT DU MODULE
  // -------------------------------------------------------

  TAX.state = {
    user: null,
    roleId: null,

    periods: [],
    documents: [],
    payments: [],
    notifications: [],

    currentVat: null,
    currentQuarter: null,
    currentAnnual: null,

    loading: false
  };

  // -------------------------------------------------------
  // 3. CONNEXION SUPABASE
  // -------------------------------------------------------

  TAX.getClient = function () {
    const client = window.cwbSupabaseClient;

    if (!client) {
      throw new Error(
        'Connexion Supabase indisponible. Veuillez actualiser le système.'
      );
    }

    return client;
  };

  // -------------------------------------------------------
  // 4. CONVERSION DES NOMBRES
  // -------------------------------------------------------

  TAX.number = function (value) {
    if (value === null || value === undefined || value === '') {
      return 0;
    }

    const result = Number(value);

    return Number.isFinite(result) ? result : 0;
  };

  // -------------------------------------------------------
  // 5. FORMATAGE DES MONTANTS
  // -------------------------------------------------------

  TAX.money = function (value) {
    const amount = TAX.number(value);

    return new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 0
    }).format(amount) + ' BIF';
  };

  // -------------------------------------------------------
  // 6. PROTECTION DU HTML
  // -------------------------------------------------------

  TAX.escapeHTML = function (value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // -------------------------------------------------------
  // 7. DATE DU JOUR
  // -------------------------------------------------------

  TAX.today = function () {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return year + '-' + month + '-' + day;
  };

  // -------------------------------------------------------
  // 8. FORMATAGE DES DATES
  // -------------------------------------------------------

  TAX.date = function (value) {
    if (!value) return '—';

    const parts = String(value).slice(0, 10).split('-');

    if (
      parts.length !== 3 ||
      parts[0].length !== 4 ||
      !parts.every(function (part) {
        return /^\d+$/.test(part);
      })
    ) {
      return '—';
    }

    return parts[2] + '/' + parts[1] + '/' + parts[0];
  };

  // -------------------------------------------------------
  // 9. VÉRIFICATION DES AUTORISATIONS
  // -------------------------------------------------------

  TAX.isAuthorizedRole = function () {
    const roleId = Number(TAX.state.roleId);

    return (
      roleId === TAX.CONFIG.CEO_ROLE_ID ||
      roleId === TAX.CONFIG.ACCOUNTANT_ROLE_ID
    );
  };

  // Seul le CEO valide les dossiers fiscaux
  TAX.canApprove = function () {
    return (
      Number(TAX.state.roleId) === TAX.CONFIG.CEO_ROLE_ID
    );
  };

  console.info(
    'C.W.B — Fondation du module fiscal chargée.'
  );

})();

/* =========================================================
   C.W.B SYSTEM
   BLOC 2 — INTERFACE FISCALE
   VERSION 2 CORRIGÉE
   ========================================================= */

(function () {
  'use strict';

  const TAX = window.CWBTaxManagement;
  if (!TAX) return;

  // Création de l'interface
  TAX.render = function () {
    const container =
      document.getElementById('taxManagementModule') ||
      document.getElementById('mainContent');

    if (!container) {
      console.error('Conteneur du module fiscal introuvable.');
      return;
    }

    container.innerHTML = `
      <section class="cwb-tax-module">

        <header>
          <h2>Gestion fiscale & comptable</h2>
          <p>Better Quality Is Our Priority</p>

          <button type="button" id="taxAlertButton">
            🔔 Alertes
            <span id="taxAlertCount">0</span>
          </button>

          <div id="taxAlertPanel" hidden>
            <h3>Notifications fiscales</h3>
            <div id="taxAlertList">
              <p>Aucune notification chargée.</p>
            </div>
          </div>
        </header>

        <nav class="tax-tabs">
          <button type="button" data-tax-tab="dashboard">
            Tableau de bord
          </button>
          <button type="button" data-tax-tab="vat">
            TVA mensuelle
          </button>
          <button type="button" data-tax-tab="quarterly">
            Résumé trimestriel
          </button>
          <button type="button" data-tax-tab="annual">
            Impôt annuel
          </button>
          <button type="button" data-tax-tab="payments">
            Paiements OBR
          </button>
          <button type="button" data-tax-tab="documents">
            Documents
          </button>
        </nav>

        <!-- TABLEAU DE BORD -->
        <section id="taxDashboard" class="tax-section">
          <h3>Situation fiscale C.W.B</h3>

          <div class="tax-kpis">
            <article>
              <h4>TVA collectée</h4>
              <p id="taxOutputVat">0 BIF</p>
            </article>

            <article>
              <h4>TVA déductible</h4>
              <p id="taxDeductibleVat">0 BIF</p>
            </article>

            <article>
              <h4>TVA à payer</h4>
              <p id="taxVatPayable">0 BIF</p>
            </article>

            <article>
              <h4>Crédit TVA</h4>
              <p id="taxVatCredit">0 BIF</p>
            </article>

            <article>
              <h4>Bénéfice comptable</h4>
              <p id="taxAccountingProfit">0 BIF</p>
            </article>

            <article>
              <h4>Estimation impôt annuel</h4>
              <p id="taxAnnualEstimate">0 BIF</p>
            </article>
          </div>
        </section>

        <!-- TVA MENSUELLE -->
        <section id="taxVatSection" class="tax-section" hidden>
          <h3>Déclaration TVA mensuelle</h3>

          <label for="taxVatMonth">Mois concerné</label>
          <input type="month" id="taxVatMonth">

          <button type="button" id="taxCalculateVat">
            Calculer la TVA
          </button>

          <button type="button" id="taxPrintVat">
            Ouvrir & Imprimer le dossier TVA
          </button>

          <div id="taxVatDetails"></div>
        </section>

        <!-- RÉSUMÉ TRIMESTRIEL -->
        <section id="taxQuarterlySection" class="tax-section" hidden>
          <h3>Résumé trimestriel TVA</h3>

          <label for="taxQuarterYear">Année</label>
          <input type="number" id="taxQuarterYear" min="2000" max="2100">

          <label for="taxQuarterSelect">Trimestre</label>
          <select id="taxQuarterSelect">
            <option value="1">1er trimestre</option>
            <option value="2">2e trimestre</option>
            <option value="3">3e trimestre</option>
            <option value="4">4e trimestre</option>
          </select>

          <button type="button" id="taxCalculateQuarter">
            Calculer le trimestre
          </button>

          <div id="taxQuarterDetails"></div>
        </section>

        <!-- IMPÔT ANNUEL -->
        <section id="taxAnnualSection" class="tax-section" hidden>
          <h3>Impôt annuel sur les bénéfices</h3>

          <label for="taxAnnualYear">Année fiscale</label>
          <input type="number" id="taxAnnualYear" min="2000" max="2100">

          <button type="button" id="taxCalculateAnnual">
            Calculer le bénéfice et l'impôt
          </button>

          <button type="button" id="taxPrintAnnual">
            Ouvrir & Imprimer le dossier fiscal annuel
          </button>

          <div id="taxAnnualDetails"></div>
        </section>

        <!-- PAIEMENTS OBR -->
        <section id="taxPaymentsSection" class="tax-section" hidden>
          <h3>Historique des paiements OBR</h3>
          <div id="taxPaymentsList"></div>
        </section>

        <!-- DOCUMENTS -->
        <section id="taxDocumentsSection" class="tax-section" hidden>
          <h3>Documents fiscaux</h3>
          <div id="taxDocumentsList"></div>
        </section>

      </section>
    `;

    TAX.bindInterface();
  };

  // Navigation et événements de l'interface
  TAX.bindInterface = function () {
    const tabs = document.querySelectorAll('[data-tax-tab]');

    const sections = {
      dashboard: 'taxDashboard',
      vat: 'taxVatSection',
      quarterly: 'taxQuarterlySection',
      annual: 'taxAnnualSection',
      payments: 'taxPaymentsSection',
      documents: 'taxDocumentsSection'
    };

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        const selected = tab.dataset.taxTab;

        Object.keys(sections).forEach(function (key) {
          const section = document.getElementById(sections[key]);

          if (section) {
            section.hidden = key !== selected;
          }
        });

        tabs.forEach(function (item) {
          const active = item.dataset.taxTab === selected;

          item.classList.toggle('active', active);
          item.setAttribute('aria-selected', String(active));
        });
      });
    });

    const alertButton = document.getElementById('taxAlertButton');

    if (alertButton) {
      alertButton.addEventListener('click', function () {
        const panel = document.getElementById('taxAlertPanel');

        if (panel) {
          panel.hidden = !panel.hidden;
        }
      });
    }

    const now = new Date();

    const vatMonth = document.getElementById('taxVatMonth');
    const quarterYear = document.getElementById('taxQuarterYear');
    const annualYear = document.getElementById('taxAnnualYear');

    const currentMonth =
      now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0');

    if (vatMonth) vatMonth.value = currentMonth;
    if (quarterYear) quarterYear.value = now.getFullYear();
    if (annualYear) annualYear.value = now.getFullYear();

    const firstTab = document.querySelector(
      '[data-tax-tab="dashboard"]'
    );

    if (firstTab) {
      firstTab.classList.add('active');
      firstTab.setAttribute('aria-selected', 'true');
    }
  };

  console.info('C.W.B — Interface fiscale version 2 chargée.');

})();

/* =========================================================
   BLOC 3 — CONNEXION SUPABASE ET CHARGEMENT DES DONNÉES
   VERSION CORRIGÉE
   ========================================================= */

(function () {
  'use strict';

  const TAX = window.CWBTaxManagement;

  if (!TAX) return;

  // -------------------------------------------------------
  // 1. CHARGEMENT ET VÉRIFICATION DE L'UTILISATEUR
  // -------------------------------------------------------

  TAX.loadUser = async function () {
    const client = TAX.getClient();

    const authResult = await client.auth.getUser();

    if (authResult.error) {
      throw authResult.error;
    }

    const user = authResult.data && authResult.data.user;

    if (!user) {
      throw new Error('Veuillez vous connecter à votre compte.');
    }

    const profileResult = await client
      .from('cwb_profiles')
      .select('id, role_id, active, full_name')
      .eq('id', user.id)
      .maybeSingle();

    if (profileResult.error) {
      throw profileResult.error;
    }

    const profile = profileResult.data;

    if (!profile) {
      throw new Error('Profil utilisateur introuvable.');
    }

    if (profile.active !== true) {
      throw new Error('Ce compte utilisateur est désactivé.');
    }

    const roleId = Number(profile.role_id);

    if (
      roleId !== TAX.CONFIG.CEO_ROLE_ID &&
      roleId !== TAX.CONFIG.ACCOUNTANT_ROLE_ID
    ) {
      throw new Error(
        'Accès refusé : réservé au CEO et au Comptable.'
      );
    }

    TAX.state.user = user;
    TAX.state.profile = profile;
    TAX.state.roleId = roleId;

    return profile;
  };

  // -------------------------------------------------------
  // 2. CHARGEMENT DES PÉRIODES FISCALES
  // -------------------------------------------------------

  TAX.loadPeriods = async function () {
    const client = TAX.getClient();

    const result = await client
      .from(TAX.CONFIG.TABLES.periods)
      .select('*')
      .order('period_start', { ascending: false });

    if (result.error) throw result.error;

    TAX.state.periods = result.data || [];

    return TAX.state.periods;
  };

  // -------------------------------------------------------
  // 3. CHARGEMENT DES DOCUMENTS FISCAUX
  // -------------------------------------------------------

  TAX.loadDocuments = async function () {
    const client = TAX.getClient();

    const result = await client
      .from(TAX.CONFIG.TABLES.documents)
      .select('*')
      .order('tax_date', { ascending: false });

    if (result.error) throw result.error;

    TAX.state.documents = result.data || [];

    return TAX.state.documents;
  };

  // -------------------------------------------------------
  // 4. CHARGEMENT DES PAIEMENTS
  // -------------------------------------------------------

  TAX.loadPayments = async function () {
    const client = TAX.getClient();

    const result = await client
      .from(TAX.CONFIG.TABLES.payments)
      .select('*')
      .order('payment_date', { ascending: false });

    if (result.error) throw result.error;

    TAX.state.payments = result.data || [];

    return TAX.state.payments;
  };

  // -------------------------------------------------------
  // 5. AFFICHAGE DES ALERTES
  // -------------------------------------------------------

  TAX.updateAlertDisplay = function () {
    const countElement = document.getElementById('taxAlertCount');
    const listElement = document.getElementById('taxAlertList');

    const notifications = TAX.state.notifications || [];

    const unread = notifications.filter(function (item) {
      return item.is_read !== true;
    });

    if (countElement) {
      countElement.textContent = String(unread.length);
      countElement.style.display = unread.length ? '' : 'none';
    }

    if (!listElement) return;

    if (!notifications.length) {
      listElement.innerHTML =
        '<p>Aucune alerte fiscale pour le moment.</p>';
      return;
    }

    listElement.innerHTML = notifications.map(function (item) {
      const title = TAX.escapeHTML(item.title || 'Alerte fiscale');
      const message = TAX.escapeHTML(item.message || '');

      const dueDate = item.due_date
        ? TAX.escapeHTML(TAX.date(item.due_date))
        : '';

      const button = item.is_read === true
        ? '<small>Déjà lue</small>'
        : (
          item.id
            ? '<button type="button" data-notification-id="' +
              TAX.escapeHTML(item.id) +
              '">Marquer comme lue</button>'
            : '<small>Identifiant indisponible</small>'
        );

      return (
        '<article class="tax-alert-item">' +
          '<strong>' + title + '</strong>' +
          '<p>' + message + '</p>' +
          (dueDate
            ? '<small>Échéance : ' + dueDate + '</small>'
            : '') +
          '<div>' + button + '</div>' +
        '</article>'
      );
    }).join('');

    listElement.onclick = async function (event) {
      const button = event.target.closest('[data-notification-id]');

      if (!button) return;

      button.disabled = true;

      try {
        await TAX.markNotificationRead(
          button.getAttribute('data-notification-id')
        );
      } catch (error) {
        button.disabled = false;

        console.error('Erreur alerte fiscale :', error);

        alert(
          error.message ||
          'Impossible de mettre à jour cette alerte.'
        );
      }
    };
  };

  // -------------------------------------------------------
  // 6. CHARGEMENT DES ALERTES
  // -------------------------------------------------------

  TAX.loadNotifications = async function () {
    const client = TAX.getClient();

    const result = await client
      .from(TAX.CONFIG.TABLES.notifications)
      .select('*')
      .order('created_at', { ascending: false });

    if (result.error) throw result.error;

    const roleId = Number(TAX.state.roleId);

    TAX.state.notifications = (result.data || []).filter(
      function (item) {
        const roles = Array.isArray(item.target_roles)
          ? item.target_roles.map(Number)
          : [
              TAX.CONFIG.CEO_ROLE_ID,
              TAX.CONFIG.ACCOUNTANT_ROLE_ID
            ];

        return roles.includes(roleId);
      }
    );

    TAX.updateAlertDisplay();

    return TAX.state.notifications;
  };

  // -------------------------------------------------------
  // 7. MARQUER UNE ALERTE COMME LUE
  // -------------------------------------------------------

  TAX.markNotificationRead = async function (notificationId) {
    if (!notificationId) {
      throw new Error('Identifiant de notification invalide.');
    }

    const client = TAX.getClient();

    const result = await client
      .from(TAX.CONFIG.TABLES.notifications)
      .update({ is_read: true })
      .eq('id', notificationId)
      .select('*')
      .maybeSingle();

    if (result.error) throw result.error;

    if (!result.data) {
      throw new Error('Alerte introuvable ou accès refusé.');
    }

    TAX.state.notifications = TAX.state.notifications.map(
      function (item) {
        return String(item.id) === String(result.data.id)
          ? result.data
          : item;
      }
    );

    TAX.updateAlertDisplay();

    return result.data;
  };

  // -------------------------------------------------------
  // 8. CHARGEMENT DE TOUTES LES DONNÉES
  // -------------------------------------------------------

  TAX.loadAll = async function () {
    TAX.state.loading = true;

    try {
      await TAX.loadUser();

      await Promise.all([
        TAX.loadPeriods(),
        TAX.loadDocuments(),
        TAX.loadPayments(),
        TAX.loadNotifications()
      ]);

      return true;
    } finally {
      TAX.state.loading = false;
    }
  };

  // -------------------------------------------------------
  // 9. INITIALISATION DU MODULE
  // -------------------------------------------------------

  TAX.initialize = async function () {
    try {
      await TAX.loadAll();

      TAX.render();
      TAX.updateAlertDisplay();

      return true;
    } catch (error) {
      console.error('Initialisation fiscale :', error);

      alert(
        error.message ||
        'Impossible de charger le module fiscal.'
      );

      return false;
    }
  };

  console.info(
    'C.W.B — Connexion et chargement fiscal chargés.'
  );

})();

/* =========================================================
   BLOC 4 — CALCUL DE LA TVA MENSUELLE
   C.W.B SYSTEM
   ========================================================= */

(function () {
  'use strict';

  const TAX = window.CWBTaxManagement;

  if (!TAX) {
    console.error('CWB TAX: Bloc 1 introuvable.');
    return;
  }

  const FINAL_STATUSES = [
    'READY',
    'FILED',
    'PAID',
    'CREDIT_CARRIED'
  ];

  /* -------------------------------------------------------
     1. DETERMINER LES DATES DU MOIS
     ------------------------------------------------------- */

  TAX.getMonthBounds = function (monthValue) {
    if (!/^\d{4}-\d{2}$/.test(monthValue || '')) {
      throw new Error('Veuillez choisir un mois valide.');
    }

    const parts = monthValue.split('-').map(Number);
    const year = parts[0];
    const month = parts[1];

    if (month < 1 || month > 12) {
      throw new Error('Le mois sélectionné est invalide.');
    }

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0));

    const nextMonth = new Date(Date.UTC(year, month, 1));
    const dueDay = Number(TAX.CONFIG.VAT_DUE_DAY) || 15;

    const dueDate = new Date(Date.UTC(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth(),
      dueDay
    ));

    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
      dueDate: dueDate.toISOString().slice(0, 10),
      previousStart: new Date(Date.UTC(
        year,
        month - 2,
        1
      )).toISOString().slice(0, 10),
      previousEnd: new Date(Date.UTC(
        year,
        month - 1,
        0
      )).toISOString().slice(0, 10)
    };
  };


  /* -------------------------------------------------------
     2. VERIFIER LE CREDIT DE TVA DU MOIS PRECEDENT
     ------------------------------------------------------- */

  TAX.getOpeningVatCredit = async function (bounds) {
    const client = TAX.getClient();

    const { data, error } = await client
      .from(TAX.CONFIG.TABLES.periods)
      .select('*')
      .eq('period_start', bounds.previousStart)
      .eq('period_end', bounds.previousEnd)
      .maybeSingle();

    if (error) {
      throw new Error(
        'Impossible de vérifier le crédit du mois précédent : ' +
        error.message
      );
    }

    // Aucun dossier précédent : aucun crédit automatique.
    if (!data) {
      return 0;
    }

    // Ne jamais reporter automatiquement un crédit
    // provenant d'un dossier encore en brouillon.
    if (!FINAL_STATUSES.includes(data.status)) {
      throw new Error(
        'Le dossier TVA du mois précédent doit être finalisé ' +
        'avant de calculer le nouveau mois.'
      );
    }

    return Math.max(
      0,
      TAX.number(data.closing_vat_credit_bif)
    );
  };


  /* -------------------------------------------------------
     3. CALCULER LA TVA DU MOIS
     ------------------------------------------------------- */

  TAX.calculateMonthlyVat = async function (monthValue) {
    const client = TAX.getClient();

    if (
      !TAX.state.user ||
      !TAX.isAuthorizedRole(TAX.state.roleId)
    ) {
      throw new Error(
        'Accès réservé au CEO et au comptable.'
      );
    }

    const bounds = TAX.getMonthBounds(monthValue);

    // Charger le dossier mensuel existant.
    const { data: existingPeriod, error: periodError } =
      await client
        .from(TAX.CONFIG.TABLES.periods)
        .select('*')
        .eq('period_start', bounds.start)
        .eq('period_end', bounds.end)
        .maybeSingle();

    if (periodError) {
      throw new Error(
        'Erreur de lecture du dossier TVA : ' +
        periodError.message
      );
    }

    // Ne pas modifier un dossier déjà prêt, déclaré ou payé.
    if (
      existingPeriod &&
      FINAL_STATUSES.includes(existingPeriod.status)
    ) {
      throw new Error(
        'Ce dossier TVA est déjà finalisé. ' +
        'Il ne peut pas être recalculé automatiquement.'
      );
    }

    // Charger uniquement les documents vérifiés du mois.
    const { data: documents, error: documentsError } =
      await client
        .from(TAX.CONFIG.TABLES.documents)
        .select('*')
        .gte('tax_date', bounds.start)
        .lte('tax_date', bounds.end)
        .eq('verification_status', 'VERIFIED');

    if (documentsError) {
      throw new Error(
        'Erreur de lecture des documents fiscaux : ' +
        documentsError.message
      );
    }

    const rows = documents || [];

    let taxableSales = 0;
    let outputVat = 0;

    let eligiblePurchaseBase = 0;
    let deductiblePurchaseVat = 0;

    let deductibleImportVat = 0;
    let otherDeductibleVat = 0;

    rows.forEach(function (doc) {
      const base = TAX.number(doc.taxable_base_bif);
      const vat = TAX.number(doc.vat_amount_bif);
      const deductibleVat = TAX.number(
        doc.deductible_vat_bif
      );

      if (doc.source_kind === 'SALE' && doc.is_taxable) {
        taxableSales += base;
        outputVat += vat;
      }

      if (
        doc.source_kind === 'PURCHASE' &&
        doc.is_deductible
      ) {
        eligiblePurchaseBase += base;
        deductiblePurchaseVat += deductibleVat;
      }

      if (
        doc.source_kind === 'IMPORT' &&
        doc.is_deductible
      ) {
        deductibleImportVat += deductibleVat;
      }

      if (
        (
          doc.source_kind === 'EXPENSE' ||
          doc.source_kind === 'ADJUSTMENT'
        ) &&
        doc.is_deductible
      ) {
        otherDeductibleVat += deductibleVat;
      }
    });

    // Crédit reporté du mois précédent.
    const openingVatCredit =
      await TAX.getOpeningVatCredit(bounds);

    const totalDeductibleVat =
      deductiblePurchaseVat +
      deductibleImportVat +
      otherDeductibleVat;

    const vatBalance =
      outputVat -
      totalDeductibleVat -
      openingVatCredit;

    const netVatPayable = Math.max(0, vatBalance);
    const closingVatCredit = Math.max(0, -vatBalance);

    const payload = {
      period_start: bounds.start,
      period_end: bounds.end,
      due_date: bounds.dueDate,
      currency: TAX.CONFIG.CURRENCY,

      taxable_sales_bif: taxableSales,
      output_vat_bif: outputVat,

      eligible_purchase_base_bif: eligiblePurchaseBase,
      deductible_purchase_vat_bif: deductiblePurchaseVat,

      deductible_import_vat_bif: deductibleImportVat,
      other_deductible_vat_bif: otherDeductibleVat,

      opening_vat_credit_bif: openingVatCredit,
      net_vat_payable_bif: netVatPayable,
      closing_vat_credit_bif: closingVatCredit,

      status: 'DRAFT',
      created_by: TAX.state.user.id
    };

    let savedPeriod;
    let saveError;

    if (existingPeriod) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const result = await client
        .from(TAX.CONFIG.TABLES.periods)
        .update(updatePayload)
        .eq('id', existingPeriod.id)
        .eq('status', 'DRAFT')
        .select()
        .maybeSingle();

      savedPeriod = result.data;
      saveError = result.error;

      if (!saveError && !savedPeriod) {
        throw new Error(
          'Le dossier a changé de statut. ' +
          'Rechargez les données avant de recommencer.'
        );
      }
    } else {
      const result = await client
        .from(TAX.CONFIG.TABLES.periods)
        .insert(payload)
        .select()
        .single();

      savedPeriod = result.data;
      saveError = result.error;
    }

    if (saveError) {
      throw new Error(
        'Impossible d’enregistrer le calcul TVA : ' +
        saveError.message
      );
    }

    TAX.state.currentVat = savedPeriod;

    // Actualiser les périodes en mémoire.
    const index = TAX.state.periods.findIndex(function (p) {
      return p.id === savedPeriod.id;
    });

    if (index >= 0) {
      TAX.state.periods[index] = savedPeriod;
    } else {
      TAX.state.periods.push(savedPeriod);
    }

    TAX.displayMonthlyVat(savedPeriod);

    return savedPeriod;
  };


  /* -------------------------------------------------------
     4. AFFICHER LE RESULTAT DU CALCUL
     ------------------------------------------------------- */

  TAX.displayMonthlyVat = function (period) {
    const container = document.getElementById(
      'taxVatDetails'
    );

    if (!container || !period) return;

    container.innerHTML = `
      <div class="tax-result-card">
        <h3>Résultat de la TVA mensuelle</h3>

        <p>
          <strong>Période :</strong>
          ${TAX.escapeHTML(period.period_start)}
          au
          ${TAX.escapeHTML(period.period_end)}
        </p>

        <p>
          Ventes imposables :
          <strong>${TAX.money(period.taxable_sales_bif)}</strong>
        </p>

        <p>
          TVA collectée :
          <strong>${TAX.money(period.output_vat_bif)}</strong>
        </p>

        <p>
          TVA déductible sur achats :
          <strong>${TAX.money(period.deductible_purchase_vat_bif)}</strong>
        </p>

        <p>
          TVA déductible sur importations :
          <strong>${TAX.money(period.deductible_import_vat_bif)}</strong>
        </p>

        <p>
          Autres TVA déductibles :
          <strong>${TAX.money(period.other_deductible_vat_bif)}</strong>
        </p>

        <p>
          Crédit du mois précédent :
          <strong>${TAX.money(period.opening_vat_credit_bif)}</strong>
        </p>

        <hr>

        <p>
          <strong>TVA à payer :</strong>
          ${TAX.money(period.net_vat_payable_bif)}
        </p>

        <p>
          <strong>Crédit à reporter :</strong>
          ${TAX.money(period.closing_vat_credit_bif)}
        </p>

        <p>
          Date limite de paiement :
          <strong>${TAX.escapeHTML(period.due_date)}</strong>
        </p>

        <p>
          Statut :
          <strong>BROUILLON — À vérifier</strong>
        </p>
      </div>
    `;
  };


  /* -------------------------------------------------------
     5. CONNECTER LE BOUTON DE CALCUL
     ------------------------------------------------------- */

  TAX.bindMonthlyVat = function () {
    const button = document.getElementById(
      'taxCalculateVat'
    );

    const monthInput = document.getElementById(
      'taxVatMonth'
    );

    if (!button || !monthInput) return;

    button.onclick = async function () {
      const monthValue = monthInput.value;

      if (!monthValue) {
        alert('Veuillez choisir le mois à calculer.');
        return;
      }

      button.disabled = true;

      try {
        await TAX.calculateMonthlyVat(monthValue);
        alert('Calcul de TVA terminé et enregistré.');
      } catch (error) {
        console.error('CWB TAX Bloc 4:', error);
        alert(error.message || 'Erreur pendant le calcul TVA.');
      } finally {
        button.disabled = false;
      }
    };
  };

})();

/* =========================================================
   BLOC 5 — CALCUL RECAPITULATIF DE LA TVA TRIMESTRIELLE
   C.W.B SYSTEM
   ========================================================= */

(function () {
  'use strict';

  const TAX = window.CWBTaxManagement;

  if (!TAX) {
    console.error('CWB TAX: Bloc 1 introuvable.');
    return;
  }

  /* -------------------------------------------------------
     1. DETERMINER LES DATES DU TRIMESTRE
     ------------------------------------------------------- */

  TAX.getQuarterBounds = function (year, quarter) {
    year = Number(year);

    const quarterNumber = Number(
      String(quarter).replace(/^Q/i, '')
    );

    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100 ||
      !Number.isInteger(quarterNumber) ||
      quarterNumber < 1 ||
      quarterNumber > 4
    ) {
      throw new Error('Année ou trimestre invalide.');
    }

    const firstMonth = (quarterNumber - 1) * 3;

    const start = new Date(Date.UTC(
      year,
      firstMonth,
      1
    ));

    const end = new Date(Date.UTC(
      year,
      firstMonth + 3,
      0
    ));

    return {
      year: year,
      quarter: quarterNumber,
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10)
    };
  };


  /* -------------------------------------------------------
     2. CALCULER LE RECAPITULATIF TRIMESTRIEL
     ------------------------------------------------------- */

  TAX.calculateQuarterlyVat = async function (
    year,
    quarter
  ) {
    const client = TAX.getClient();

    if (
      !TAX.state.user ||
      !TAX.isAuthorizedRole(TAX.state.roleId)
    ) {
      throw new Error(
        'Accès réservé au CEO et au comptable.'
      );
    }

    const bounds = TAX.getQuarterBounds(year, quarter);

    const { data: periods, error } = await client
      .from(TAX.CONFIG.TABLES.periods)
      .select('*')
      .gte('period_start', bounds.start)
      .lte('period_start', bounds.end)
      .order('period_start', { ascending: true });

    if (error) {
      throw new Error(
        'Impossible de charger les dossiers mensuels : ' +
        error.message
      );
    }

    const monthlyPeriods = periods || [];

    if (monthlyPeriods.length !== 3) {
      throw new Error(
        'Le trimestre doit contenir exactement trois dossiers ' +
        'mensuels enregistrés. Vérifiez les trois mois.'
      );
    }

    // Vérifier que les trois dossiers correspondent
    // bien aux trois mois du trimestre.
    for (let i = 0; i < 3; i++) {
      const expectedStart = new Date(Date.UTC(
        bounds.year,
        (bounds.quarter - 1) * 3 + i,
        1
      )).toISOString().slice(0, 10);

      if (monthlyPeriods[i].period_start !== expectedStart) {
        throw new Error(
          'Un dossier mensuel est manquant ou incorrect.'
        );
      }
    }

    let taxableSales = 0;
    let outputVat = 0;
    let purchaseBase = 0;
    let purchaseVat = 0;
    let importVat = 0;
    let otherVat = 0;
    let totalVatPayable = 0;

    monthlyPeriods.forEach(function (period) {
      taxableSales += TAX.number(
        period.taxable_sales_bif
      );

      outputVat += TAX.number(
        period.output_vat_bif
      );

      purchaseBase += TAX.number(
        period.eligible_purchase_base_bif
      );

      purchaseVat += TAX.number(
        period.deductible_purchase_vat_bif
      );

      importVat += TAX.number(
        period.deductible_import_vat_bif
      );

      otherVat += TAX.number(
        period.other_deductible_vat_bif
      );

      totalVatPayable += TAX.number(
        period.net_vat_payable_bif
      );
    });

    // Le crédit final est celui du dernier mois.
    // Ne pas additionner les crédits mensuels.
    const openingVatCredit = TAX.number(
      monthlyPeriods[0].opening_vat_credit_bif
    );

    const closingVatCredit = TAX.number(
      monthlyPeriods[2].closing_vat_credit_bif
    );

    const totalDeductibleVat =
      purchaseVat + importVat + otherVat;

    const allFinalized = monthlyPeriods.every(
      function (period) {
        return [
          'READY',
          'FILED',
          'PAID',
          'CREDIT_CARRIED'
        ].includes(period.status);
      }
    );

    const summary = {
      year: bounds.year,
      quarter: bounds.quarter,
      period_start: bounds.start,
      period_end: bounds.end,

      taxable_sales_bif: taxableSales,
      output_vat_bif: outputVat,

      eligible_purchase_base_bif: purchaseBase,
      deductible_purchase_vat_bif: purchaseVat,
      deductible_import_vat_bif: importVat,
      other_deductible_vat_bif: otherVat,

      total_deductible_vat_bif: totalDeductibleVat,
      opening_vat_credit_bif: openingVatCredit,
      net_vat_payable_bif: totalVatPayable,
      closing_vat_credit_bif: closingVatCredit,

      monthly_periods: monthlyPeriods,
      is_finalized: allFinalized
    };

    TAX.state.currentQuarter = summary;

    TAX.displayQuarterlyVat(summary);

    return summary;
  };


  /* -------------------------------------------------------
     3. AFFICHER LES RESULTATS DU TRIMESTRE
     ------------------------------------------------------- */

  TAX.displayQuarterlyVat = function (summary) {
    const container = document.getElementById(
      'taxQuarterDetails'
    );

    if (!container || !summary) return;

    const monthlyRows = summary.monthly_periods.map(
      function (period) {
        return `
          <tr>
            <td>${TAX.escapeHTML(period.period_start)}</td>
            <td>${TAX.money(period.output_vat_bif)}</td>
            <td>${TAX.money(period.net_vat_payable_bif)}</td>
            <td>${TAX.money(period.closing_vat_credit_bif)}</td>
            <td>${TAX.escapeHTML(period.status)}</td>
          </tr>
        `;
      }
    ).join('');

    container.innerHTML = `
      <div class="tax-result-card">

        <h3>
          Récapitulatif TVA — T${summary.quarter}
          ${summary.year}
        </h3>

        <p>
          Période :
          <strong>
            ${TAX.escapeHTML(summary.period_start)}
            au
            ${TAX.escapeHTML(summary.period_end)}
          </strong>
        </p>

        <h4>Résultats des trois mois</h4>

        <div style="overflow-x:auto;">
          <table class="tax-table">
            <thead>
              <tr>
                <th>Mois</th>
                <th>TVA collectée</th>
                <th>TVA à payer</th>
                <th>Crédit final</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              ${monthlyRows}
            </tbody>
          </table>
        </div>

        <hr>

        <p>
          Ventes imposables :
          <strong>
            ${TAX.money(summary.taxable_sales_bif)}
          </strong>
        </p>

        <p>
          TVA collectée :
          <strong>
            ${TAX.money(summary.output_vat_bif)}
          </strong>
        </p>

        <p>
          TVA déductible sur achats :
          <strong>
            ${TAX.money(summary.deductible_purchase_vat_bif)}
          </strong>
        </p>

        <p>
          TVA déductible sur importations :
          <strong>
            ${TAX.money(summary.deductible_import_vat_bif)}
          </strong>
        </p>

        <p>
          Autres TVA déductibles :
          <strong>
            ${TAX.money(summary.other_deductible_vat_bif)}
          </strong>
        </p>

        <p>
          Crédit au début du trimestre :
          <strong>
            ${TAX.money(summary.opening_vat_credit_bif)}
          </strong>
        </p>

        <hr>

        <p>
          <strong>
            Total TVA à payer pendant le trimestre :
            ${TAX.money(summary.net_vat_payable_bif)}
          </strong>
        </p>

        <p>
          <strong>
            Crédit restant à reporter :
            ${TAX.money(summary.closing_vat_credit_bif)}
          </strong>
        </p>

        <p>
          Statut des trois dossiers :
          <strong>
            ${summary.is_finalized
              ? 'Tous finalisés'
              : 'Calcul provisoire — validation nécessaire'}
          </strong>
        </p>

      </div>
    `;
  };


  /* -------------------------------------------------------
     4. CONNECTER LE BOUTON TRIMESTRIEL
     ------------------------------------------------------- */

  TAX.bindQuarterlyVat = function () {
    const button = document.getElementById(
      'taxCalculateQuarter'
    );

    const yearInput = document.getElementById(
      'taxQuarterYear'
    );

    const quarterInput = document.getElementById(
      'taxQuarterSelect'
    );

    if (!button || !yearInput || !quarterInput) {
      return;
    }

    button.onclick = async function () {
      button.disabled = true;

      try {
        await TAX.calculateQuarterlyVat(
          yearInput.value,
          quarterInput.value
        );

      } catch (error) {
        console.error('CWB TAX Bloc 5:', error);

        alert(
          error.message ||
          'Erreur pendant le calcul trimestriel.'
        );

      } finally {
        button.disabled = false;
      }
    };
  };

})();

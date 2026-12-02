/* UniLoad TMA — Clean Minimalist Mobile Client */
(() => {
    'use strict';

    const tg = window.Telegram?.WebApp;
    const INIT_DATA = tg?.initData || '';
    const START_PARAM = tg?.initDataUnsafe?.start_param
        || new URLSearchParams(location.search).get('tgWebAppStartParam')
        || '';

    function syncTheme() {
        const dark = tg?.colorScheme ? tg.colorScheme === 'dark'
            : window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        try {
            tg?.setHeaderColor?.('secondary_bg_color');
            tg?.setBackgroundColor?.('secondary_bg_color');
            tg?.setBottomBarColor?.('secondary_bg_color');
        } catch (_) {}
    }
    function syncSafeArea() {
        const root = document.documentElement;
        const sa = tg?.safeAreaInset || {};
        const csa = tg?.contentSafeAreaInset || {};
        const topSa = Number(sa.top) || 0;
        const topCsa = Number(csa.top) || 0;
        const botSa = Number(sa.bottom) || 0;
        let totalTop = topSa + topCsa;
        if (tg?.isFullscreen && totalTop < 88) {
            totalTop = Math.max(totalTop, 88);
        }
        if (totalTop > 0) {
            root.style.setProperty('--safe-top', `${totalTop}px`);
        }
        if (botSa > 0) {
            root.style.setProperty('--safe-bottom', `${Math.max(14, botSa)}px`);
        }
        root.classList.toggle('tg-fullscreen', Boolean(tg?.isFullscreen || totalTop >= 54));
    }

    if (tg) {
        tg.ready();
        tg.expand();
        tg.disableVerticalSwipes?.();
        tg.onEvent?.('themeChanged', syncTheme);
        tg.onEvent?.('safeAreaChanged', syncSafeArea);
        tg.onEvent?.('contentSafeAreaChanged', syncSafeArea);
        tg.onEvent?.('fullscreenChanged', syncSafeArea);
        tg.onEvent?.('viewportChanged', syncSafeArea);
    }
    syncTheme();
    syncSafeArea();

    const haptic = {
        tap: (s = 'light') => { try { tg?.HapticFeedback?.impactOccurred(s); } catch (_) {} },
        select: () => { try { tg?.HapticFeedback?.selectionChanged(); } catch (_) {} },
        ok: () => { try { tg?.HapticFeedback?.notificationOccurred('success'); } catch (_) {} },
        err: () => { try { tg?.HapticFeedback?.notificationOccurred('error'); } catch (_) {} },
    };

    const DICT = {
        ru: {
            role_admin: 'Заведующий',
            role_admin_full: 'Заведующий кафедрой',
            role_teacher: 'Преподаватель',
            role_teacher_full: 'Преподаватель',
            role_viewer: 'Методист',
            role_viewer_full: 'Методист УМО',
            tab_streams: 'Потоки',
            tab_teachers: 'Преподаватели',
            tab_balance: 'Баланс',
            tab_hub: 'Профиль',
            tab_reports: 'Профиль',
            search_streams: 'Предмет, группа, фамилия…',
            search_teachers: 'ФИО, должность, компетенции…',
            f_all: 'Все',
            f_free: 'Свободные',
            f_assigned: 'Назначены',
            f_sem1_full: '1 семестр',
            f_sem2_full: '2 семестр',
            f_split_full: 'Несколько лекторов (Сплит)',
            f_vac: 'Вакансии',
            f_split: 'Сплит',
            f_sem1: '1 сем',
            f_sem2: '2 сем',
            f_lec: 'Лекции',
            f_mag: 'Магистратура',
            filters_title: 'Фильтры',
            filter_sem_lbl: 'Семестр',
            filter_comp_lbl: 'Состав лекторов',
            filter_any: 'Любой',
            filter_split_only: 'Несколько лекторов',
            filter_reset: 'Сбросить',
            filter_done: 'Готово',
            tf_all: 'Все',
            tf_staff: 'Штат',
            tf_vac_dept: 'Вакансии кафедры',
            tf_imbalance: 'Перегруз/Недогруз',
            tf_imb_short: 'Перекос',
            tf_over: 'Перегруз',
            tf_under: 'Недогруз',
            tf_norm: 'В норме',
            tf_vac: 'Вакансии',
            streams_found: 'Потоков',
            teachers_found: 'Всего',
            add_stream: '+ Поток',
            add_teacher: '+ Добавить',
            add_user: '+ Доступ',
            dept_settings_btn: 'Параметры кафедры',
            bulk_enter: 'Выбрать',
            bulk_cancel: 'Готово',
            bulk_select_vis: 'Выбрать все',
            bulk_deselect_vis: 'Снять выбор',
            bulk_selected_cnt: 'Выбрано',
            bulk_assign_btn: 'Назначить',
            unassign_btn: 'Снять',
            cancel_btn: 'Отмена',
            unassigned_ok: 'Снято',
            lec_badge: 'Лек + Пр',
            lab_badge: 'Лаб / Пр',
            mag_badge: 'Маг',
            vac_badge: 'Вакансия',
            pool_badge: 'Фонд кафедры',
            cr: 'кред',
            hr: 'ч',
            sem: 'сем',
            rate_short: 'ст.',
            unassigned: 'Не назначено',
            free_rem: 'свободно',
            more_teachers: 'ещё',
            nothing_found: 'Ничего не найдено',
            mode_quick: 'Быстро',
            mode_split: 'По долям',
            current_alloc: 'Назначены',
            clear_all: 'Снять всё',
            replace_who: 'Заменить долю:',
            in_stream: '✓ В потоке',
            add_to_stream: '+ Добавить',
            replace_btn: 'Заменить',
            tap_to_replace_hint: 'Нажмите «+ Добавить» у нескольких преподавателей — кредиты разделятся автоматически. Чтобы заменить кого-то одного, нажмите на его плашку выше.',
            top3_title: 'Рекомендации',
            all_teachers: 'Штатные преподаватели',
            vac_section_title: 'Вакантные ставки и фонд кафедры',
            assign_vac_btn: 'На вакансию',
            assign_1tap: 'Назначить',
            r_profile: 'Профиль',
            r_senior: 'Степень',
            r_free: 'Свободно',
            r_overload: 'Перегруз',
            r_sem_ok: 'сем ок',
            r_sem_busy: 'сем плотный',
            split_bar: 'Распределено',
            split_of: 'из',
            split_preset_2: '50 / 50',
            split_preset_3: 'На 3',
            split_fill: 'Остаток',
            split_add: '+ Добавить преподавателя',
            split_save: 'Сохранить',
            edit_btn: 'Изменить',
            delete_btn: 'Удалить',
            confirm_del_btn: 'Подтвердить удаление',
            save_btn: 'Сохранить',
            close_btn: 'Закрыть',
            dl_pdf_btn: 'Скачать PDF',
            hire_on_vac_btn: 'Принять сотрудника на вакансию',
            t_form_new: 'Новый преподаватель',
            t_form_edit: 'Профиль преподавателя',
            t_form_hire: 'Прием на вакансию',
            t_type_staff: 'Сотрудник',
            t_type_vac: 'Вакансия',
            t_vac_hint: 'Резервная ставка под будущего сотрудника. При приеме человека все назначенные потоки перейдут ему автоматически.',
            lbl_fio: 'ФИО',
            ph_fio: 'Ахметов Серик Канатович',
            lbl_vac_name: 'Название вакансии',
            ph_vac_name: 'Вакансия (Сети / Python)',
            lbl_pos: 'Должность',
            lbl_deg: 'Степень',
            lbl_rate: 'Ставка',
            lbl_target: 'Норма в год (кред)',
            lbl_comp: 'Компетенции',
            ph_comp: 'Базы данных, Сети, Python…',
            lbl_role: 'Роль',
            s_form_new: 'Новый поток',
            s_form_edit: 'Параметры потока',
            lbl_disc_ru: 'Дисциплина (РУС)',
            lbl_disc_kk: 'Пән атауы (ҚАЗ)',
            lbl_groups: 'Группы',
            lbl_students: 'Студентов',
            lbl_credits: 'Кредиты',
            lbl_sem: 'Семестр',
            lbl_kind: 'Занятия',
            lbl_level: 'Уровень',
            lvl_bach: 'Бакалавриат',
            lvl_mag: 'Магистратура',
            dept_title: 'Параметры кафедры',
            lbl_dept_ru: 'Название (РУС)',
            lbl_dept_kk: 'Атауы (ҚАЗ)',
            lbl_acad_year: 'Учебный год',
            lbl_base_norm: 'Норма на 1.0 ставку',
            u_form_new: 'Новый доступ',
            lbl_link_teacher: 'Карточка ППС',
            link_teacher_auto: 'Создать новую карточку ППС',
            teacher_no_streams: 'Нагрузка пока не назначена — заведующий ещё не распределил вам дисциплины.',
            bal_total: 'План кред',
            bal_over: 'Перегруз',
            bal_under: 'Недогруз',
            bal_apply_all: 'Применить все',
            bal_transfer: 'Передать',
            bal_empty: 'Перегрузок и свободных потоков нет',
            bal_closed: 'План закрыт',
            bal_assigned_title: 'План распределён',
            bal_balanced_sub: 'баланс в норме',
            bal_imbalance_sub: 'с перекосом',
            bal_norm: 'В норме',
            bal_imbalance: 'Перекос',
            bal_vac: 'Вакансии',
            bal_tab_attn: 'Перекос',
            bal_tab_recs: 'Рекомендации',
            bal_recs_count: 'Рекомендации',
            bal_apply_all_short: 'Применить все',
            bal_transfer_short: 'Передать',
            bal_why: 'Почему:',
            bal_unassigned_streams: 'Потоки без преподавателя',
            bal_open_list: 'Открыть список',
            hub_inbox: 'Заявки',
            hub_reports: 'Документы',
            hub_access: 'Доступ',
            docs_summary_title: 'Сводные документы',
            docs_f3_sub: 'Лист А4 · вся кафедра',
            docs_csv_sub: 'Таблица CSV',
            f2_list_title: 'Индивидуальные планы · Форма №2',
            f2_badge: 'План в PDF',
            open_f3_a4: 'Сводная ведомость кафедры (Форма №3)',
            open_f2_a4: 'Индивидуальный план (Форма №2)',
            exp_gsheets: 'Экспорт в Excel / Google Таблицы',
            copy_invite: 'Копировать ссылку',
            copied: 'Ссылка скопирована',
            share_tg: 'Пригласить',
            linked_lbl: 'Подключен',
            not_linked_lbl: 'Не входил',
            unlink_btn: 'Отвязать',
            inbox_empty: 'Заявок от преподавателей пока нет',
            inbox_hint: 'Сюда поступают подтверждения нагрузки и комментарии от преподавателей из их личного кабинета.',
            lang_lbl: 'Язык интерфейса',
            dept_lbl: 'Кафедра и норма',
            req_approve: 'Принять',
            req_reject: 'Отклонить',
            status_approved: 'Подтверждено',
            status_pending: 'Ожидает',
            status_rejected: 'Отклонено',
            my_load_lbl: 'Моя нагрузка',
            my_norm: 'Норма',
            my_confirm_btn: 'Подтвердить нагрузку',
            my_confirmed: 'Нагрузка подтверждена',
            my_note_btn: 'Написать заведующему',
            my_note_ph: 'Комментарий или пожелание…',
            my_send: 'Отправить',
            my_courses: 'Потоки',
            my_requests: 'Обращения',
            my_profile_title: 'Мой профиль (Карточка ППС)',
            my_profile_btn: 'Профиль',
            edit_my_profile_btn: 'Редактировать профиль',
            my_profile_edit_title: 'Редактирование профиля',
            my_profile_hint: 'Заведующий кафедрой получит уведомление об изменениях',
            comp_empty_hint: 'Компетенции не указаны. Нажмите «Редактировать», чтобы добавить дисциплины и навыки.',
            rate_fixed_hint: 'Ставка и норма нагрузки устанавливаются кафедрой',
            profile_saved: 'Профиль сохранён',
            comment_mark_read: 'Прочитано',
            comment_status_new: 'Новое сообщение',
            comment_status_read: 'Прочитано',
            comment_open_tg: 'Написать в Telegram',
            comment_badge: 'Сообщение',
            my_notes_title: 'Мои обращения к заведующему',
            note_status_pending: 'Отправлено',
            note_status_read: 'Ознакомлен(а)',
            unlinked_title: 'Вход по приглашению',
            unlinked_desc: 'Вставьте ссылку или код от заведующего:',
            invite_ph: 'Код или ссылка (t.me/…)',
            invite_btn: 'Войти в кабинет',
            invite_hint: 'Персональная ссылка выдается заведующим вашей кафедры',
            onb_subtitle: 'Распределение учебной нагрузки',
            onb_role_teacher: 'Преподаватель',
            onb_role_head: 'Заведующий',
            onb_fio_lbl: 'ФИО',
            onb_dept_lbl: 'Кафедра',
            onb_invite_lbl: 'Код или ссылка приглашения',
            onb_mode_lbl: 'Исходные данные',
            onb_mode_clean: 'Своя таблица Excel',
            onb_mode_clean_sub: 'Чистая база и загрузка вашего файла .xlsx / .csv',
            onb_mode_demo: 'Демо-кафедра',
            onb_mode_demo_sub: 'Готовый пример: 62 дисциплины и 24 преподавателя',
            claim_admin_btn: 'Открыть демо-кафедру без настройки →',
            logout_btn: 'Выйти из аккаунта',
            logout_action: 'Отвязать Telegram',
            logout_confirm_desc: 'Ваш Telegram-аккаунт будет отвязан от кафедры. Все данные кафедры сохранятся, и вы сможете войти снова по ссылке или коду.',
            dev_title: 'Выбор профиля (браузер)',
            dev_desc: 'В Telegram профиль определяется автоматически.',
            saved: 'Сохранено',
            deleted: 'Удалено',
            undone: 'Отменено',
            undo: 'Отменить',
            err_over: 'Сумма долей больше кредитов потока',
            err_last_admin: 'Нельзя снять права с единственного заведующего',
            err_generic: 'Проверьте заполнение полей',
            err_invalid_invite: 'Код или ссылка не найдены',
            import_row_lbl: 'Импорт нагрузки',
            import_row_btn: 'Excel / CSV',
            import_title: 'Импорт нагрузки',
            import_desc: 'Загрузите файл Excel или CSV для автоматического создания потоков и преподавателей.',
            import_mode_append: 'Дополнить базу',
            import_mode_replace: 'Заменить всё',
            import_mode_append_desc: 'Новые потоки добавятся к существующим без удаления данных',
            import_mode_replace_desc: 'Текущие потоки и назначения будут удалены перед импортом',
            import_drop_title: 'Выбрать файл (.xlsx, .csv)',
            import_drop_sub: 'Нажмите для выбора таблицы с устройства',
            import_template_action: 'Скачать образец таблицы (.csv)',
            import_paste_toggle: 'Вставить строки текстом вручную',
            import_paste_ph: 'Семестр | Дисциплина | Группа | Кредиты | Преподаватель',
            import_run_btn: 'Импортировать текст',
            import_done: 'Импортировано',
            import_uploading: 'Импорт файла...',
            import_dev_tools: 'Для тестирования:',
            reset_empty_btn: 'Очистить базу',
            reset_demo_btn: 'Демо-данные',
            reset_confirm_empty: 'Вы уверены, что хотите полностью очистить базу кафедры? Все потоки и назначения будут удалены.',
            reset_confirm_demo: 'Загрузить демонстрационную нагрузку кафедры?',
            setup_box_title: 'Настройка кафедры',
            setup_box_desc: 'Укажите данные для запуска рабочего пространства.',
            setup_dept_ph: 'Название кафедры (напр. ВШ-ВТ)',
            setup_fio_ph: 'Ваше ФИО (напр. Бояров Б.М.)',
            setup_clean_lbl: 'Пустая база (для загрузки своего Excel)',
            setup_start_btn: 'Запустить кафедру',
            copy_all_invites: 'Все ссылки',
            all_invites_copied: 'Ссылки скопированы',
        },
        kk: {
            role_admin: 'Меңгеруші',
            role_admin_full: 'Кафедра меңгерушісі',
            role_teacher: 'Оқытушы',
            role_teacher_full: 'Оқытушы',
            role_viewer: 'Әдіскер',
            role_viewer_full: 'ОӘБ әдіскері',
            tab_streams: 'Ағындар',
            tab_teachers: 'Оқытушылар',
            tab_balance: 'Теңгерім',
            tab_hub: 'Профиль',
            tab_reports: 'Профиль',
            search_streams: 'Пән, топ, тегі…',
            search_teachers: 'Аты-жөні, лауазымы, құзыреті…',
            f_all: 'Барлығы',
            f_free: 'Бос',
            f_assigned: 'Бөлінген',
            f_sem1_full: '1 семестр',
            f_sem2_full: '2 семестр',
            f_split_full: 'Бірнеше оқытушы (Сплит)',
            f_vac: 'Бос орын',
            f_split: 'Бөлінген',
            f_sem1: '1 сем',
            f_sem2: '2 сем',
            f_lec: 'Дәрістер',
            f_mag: 'Магистратура',
            filters_title: 'Сүзгілер',
            filter_sem_lbl: 'Семестр',
            filter_comp_lbl: 'Оқытушылар құрамы',
            filter_any: 'Кез келген',
            filter_split_only: 'Бірнеше оқытушы',
            filter_reset: 'Тазалау',
            filter_done: 'Дайын',
            tf_all: 'Барлығы',
            tf_staff: 'Штат',
            tf_vac_dept: 'Кафедра бос орындары',
            tf_imbalance: 'Артық/Кем жүктеме',
            tf_imb_short: 'Ауытқу',
            tf_over: 'Артық',
            tf_under: 'Кем',
            tf_norm: 'Қалыпты',
            tf_vac: 'Бос орындар',
            streams_found: 'Ағындар',
            teachers_found: 'Барлығы',
            add_stream: '+ Ағын',
            add_teacher: '+ Қосу',
            add_user: '+ Рұқсат',
            dept_settings_btn: 'Кафедра баптаулары',
            bulk_enter: 'Таңдау',
            bulk_cancel: 'Дайын',
            bulk_select_vis: 'Бәрін таңдау',
            bulk_deselect_vis: 'Таңдауды алу',
            bulk_selected_cnt: 'Таңдалды',
            bulk_assign_btn: 'Бекіту',
            unassign_btn: 'Шешу',
            cancel_btn: 'Бас тарту',
            unassigned_ok: 'Шешілді',
            lec_badge: 'Дәріс + Тәж',
            lab_badge: 'Зерт / Тәж',
            mag_badge: 'Маг',
            vac_badge: 'Бос орын',
            pool_badge: 'Кафедра қоры',
            cr: 'кред',
            hr: 'сағ',
            sem: 'сем',
            rate_short: 'ст.',
            unassigned: 'Бекітілмеген',
            free_rem: 'бос',
            more_teachers: 'тағы',
            nothing_found: 'Ештеңе табылмады',
            mode_quick: 'Жылдам',
            mode_split: 'Үлеспен',
            current_alloc: 'Бекітілген',
            clear_all: 'Бәрін босату',
            replace_who: 'Ауыстырылатын үлес:',
            in_stream: '✓ Ағында',
            add_to_stream: '+ Қосу',
            replace_btn: 'Ауыстыру',
            tap_to_replace_hint: 'Бірнеше оқытушыны қосу үшін «+ Қосу» басыңыз — кредиттер автоматты бөлінеді. Біреуін ауыстыру үшін жоғарыдағы атын басыңыз.',
            top3_title: 'Ұсыныстар',
            all_teachers: 'Штаттық оқытушылар',
            vac_section_title: 'Бос орындар мен кафедра қоры',
            assign_vac_btn: 'Бос орынға',
            assign_1tap: 'Бекіту',
            r_profile: 'Бейіні сай',
            r_senior: 'Дәреже',
            r_free: 'Бос қор',
            r_overload: 'Артық',
            r_sem_ok: 'сем сай',
            r_sem_busy: 'сем тығыз',
            split_bar: 'Бөлінгені',
            split_of: '/',
            split_preset_2: '50 / 50',
            split_preset_3: '3-ке',
            split_fill: 'Қалдық',
            split_add: '+ Оқытушы қосу',
            split_save: 'Сақтау',
            edit_btn: 'Өзгерту',
            delete_btn: 'Өшіру',
            confirm_del_btn: 'Өшіруді растау',
            save_btn: 'Сақтау',
            close_btn: 'Жабу',
            dl_pdf_btn: 'PDF жүктеу',
            hire_on_vac_btn: 'Бос орынға қызметкер қабылдау',
            t_form_new: 'Жаңа оқытушы',
            t_form_edit: 'Оқытушы профилі',
            t_form_hire: 'Бос орынға қабылдау',
            t_type_staff: 'Қызметкер',
            t_type_vac: 'Бос орын',
            t_vac_hint: 'Болашақ маманға арналған резервтік ставка. Қызметкер қабылданғанда барлық ағындар соған өтеді.',
            lbl_fio: 'Аты-жөні',
            ph_fio: 'Ахметов Серік Қанатұлы',
            lbl_vac_name: 'Бос орын атауы',
            ph_vac_name: 'Бос орын (Желілер / Python)',
            lbl_pos: 'Лауазымы',
            lbl_deg: 'Дәрежесі',
            lbl_rate: 'Ставка',
            lbl_target: 'Жылдық норма (кред)',
            lbl_comp: 'Құзыреттер',
            ph_comp: 'Деректер қоры, Желілер, Python…',
            lbl_role: 'Рөлі',
            s_form_new: 'Жаңа ағын',
            s_form_edit: 'Ағын параметрлері',
            lbl_disc_ru: 'Пән (ОРЫС)',
            lbl_disc_kk: 'Пән (ҚАЗ)',
            lbl_groups: 'Топтар',
            lbl_students: 'Студент саны',
            lbl_credits: 'Кредит',
            lbl_sem: 'Семестр',
            lbl_kind: 'Сабақ түрі',
            lbl_level: 'Деңгей',
            lvl_bach: 'Бакалавриат',
            lvl_mag: 'Магистратура',
            dept_title: 'Кафедра баптаулары',
            lbl_dept_ru: 'Атауы (ОРЫС)',
            lbl_dept_kk: 'Атауы (ҚАЗ)',
            lbl_acad_year: 'Оқу жылы',
            lbl_base_norm: '1.0 ставка нормасы',
            u_form_new: 'Жаңа рұқсат',
            lbl_link_teacher: 'ПОҚ карточкасы',
            link_teacher_auto: 'Жаңа ПОҚ карточкасын жасау',
            teacher_no_streams: 'Жүктеме әлі тағайындалмаған — меңгеруші пәндерді әлі бөлген жоқ.',
            bal_total: 'Жоспар кред',
            bal_over: 'Артық',
            bal_under: 'Кем',
            bal_apply_all: 'Бәрін қолдану',
            bal_transfer: 'Аудару',
            bal_empty: 'Артық жүктеме мен бос ағындар жоқ',
            bal_closed: 'Жоспар жабылды',
            bal_assigned_title: 'Жоспар бөлінді',
            bal_balanced_sub: 'теңгерім қалыпты',
            bal_imbalance_sub: 'ауытқуы бар',
            bal_norm: 'Қалыпты',
            bal_imbalance: 'Ауытқу',
            bal_vac: 'Бос орындар',
            bal_tab_attn: 'Ауытқу',
            bal_tab_recs: 'Ұсыныстар',
            bal_recs_count: 'Ұсыныстар',
            bal_apply_all_short: 'Бәрін қолдану',
            bal_transfer_short: 'Аудару',
            bal_why: 'Неге:',
            bal_unassigned_streams: 'Оқытушысыз ағындар',
            bal_open_list: 'Тізімді ашу',
            hub_inbox: 'Өтініштер',
            hub_reports: 'Құжаттар',
            hub_access: 'Рұқсат',
            docs_summary_title: 'Жиынтық құжаттар',
            docs_f3_sub: 'А4 парағы · бүкіл кафедра',
            docs_csv_sub: 'CSV кестесі',
            f2_list_title: 'Жеке жоспарлар · №2 нысан',
            f2_badge: 'PDF жоспар',
            open_f3_a4: 'Кафедраның жиынтық ведомосі (№3 нысан)',
            open_f2_a4: 'Жеке жоспар (№2 нысан)',
            exp_gsheets: 'Excel / Google Кестеге экспорттау',
            copy_invite: 'Сілтемені көшіру',
            copied: 'Сілтеме көшірілді',
            share_tg: 'Шақыру',
            linked_lbl: 'Қосылған',
            not_linked_lbl: 'Кірмеген',
            unlink_btn: 'Ажырату',
            inbox_empty: 'Оқытушылардан өтініштер әлі жоқ',
            inbox_hint: 'Мұнда оқытушылардың жеке кабинетінен жүктемені растау мен пікірлер түседі.',
            lang_lbl: 'Интерфейс тілі',
            dept_lbl: 'Кафедра және норма',
            req_approve: 'Қабылдау',
            req_reject: 'Қайтару',
            status_approved: 'Расталды',
            status_pending: 'Күтілуде',
            status_rejected: 'Қабылданбады',
            my_load_lbl: 'Менің жүктемем',
            my_norm: 'Норма',
            my_confirm_btn: 'Жүктемені растау',
            my_confirmed: 'Жүктеме расталды',
            my_note_btn: 'Меңгерушіге жазу',
            my_note_ph: 'Ұсыныс немесе пікір…',
            my_send: 'Жіберу',
            my_courses: 'Ағындар',
            my_requests: 'Өтініштер',
            my_profile_title: 'Менің профилім',
            my_profile_btn: 'Профиль',
            edit_my_profile_btn: 'Профильді өңдеу',
            my_profile_edit_title: 'Профильді өңдеу',
            my_profile_hint: 'Кафедра меңгерушісі өзгерістер туралы хабарлама алады',
            comp_empty_hint: 'Құзыреттер көрсетілмеген. Пәндерді қосу үшін «Өңдеу» батырмасын басыңыз.',
            rate_fixed_hint: 'Мөлшерлеме мен жүктеме нормасын кафедра белгілейді',
            profile_saved: 'Профиль сақталды',
            comment_mark_read: 'Оқылды',
            comment_status_new: 'Жаңа хабарлама',
            comment_status_read: 'Оқылды',
            comment_open_tg: 'Telegram-ға жазу',
            comment_badge: 'Хабарлама',
            my_notes_title: 'Меңгерушіге өтініштер',
            note_status_pending: 'Жіберілді',
            note_status_read: 'Танысты',
            unlinked_title: 'Шақыру бойынша кіру',
            unlinked_desc: 'Меңгеруші берген сілтемені немесе кодты енгізіңіз:',
            invite_ph: 'Код немесе сілтеме (t.me/…)',
            invite_btn: 'Кабинетке кіру',
            invite_hint: 'Жеке сілтемені кафедра меңгерушісі береді',
            onb_subtitle: 'Оқу жүктемесін бөлу жүйесі',
            onb_role_teacher: 'Оқытушы',
            onb_role_head: 'Меңгеруші',
            onb_fio_lbl: 'Аты-жөніңіз',
            onb_dept_lbl: 'Кафедра атауы',
            onb_invite_lbl: 'Шақыру коды немесе сілтемесі',
            onb_mode_lbl: 'Бастапқы деректер',
            onb_mode_clean: 'Өз Excel кестем',
            onb_mode_clean_sub: 'Таза база және .xlsx / .csv файлын жүктеу',
            onb_mode_demo: 'Демо-кафедра',
            onb_mode_demo_sub: 'Дайын үлгі: 62 пән және 24 оқытушы',
            claim_admin_btn: 'Демо-кафедраны баптаусыз ашу →',
            logout_btn: 'Аккаунттан шығу',
            logout_action: 'Telegram байланысын үзу',
            logout_confirm_desc: 'Telegram аккаунтыңыз кафедрадан ажыратылады. Барлық деректер сақталады, қайтадан код немесе сілтеме арқылы кіре аласыз.',
            dev_title: 'Профиль таңдау (браузер)',
            dev_desc: 'Telegram ішінде профиль автоматты анықталады.',
            saved: 'Сақталды',
            deleted: 'Өшірілді',
            undone: 'Қайтарылды',
            undo: 'Қайтару',
            err_over: 'Үлестер қосындысы ағын кредитінен асып кетті',
            err_last_admin: 'Жалғыз меңгерушінің құқығын алуға болмайды',
            err_generic: 'Өрістерді тексеріңіз',
            err_invalid_invite: 'Код немесе сілтеме табылмады',
            import_row_lbl: 'Жүктеме импорты',
            import_row_btn: 'Excel / CSV',
            import_title: 'Жүктеме импорты',
            import_desc: 'Ағындар мен оқытушыларды автоматты құру үшін Excel немесе CSV файлын жүктеңіз.',
            import_mode_append: 'Базаны толықтыру',
            import_mode_replace: 'Барлығын ауыстыру',
            import_mode_append_desc: 'Жаңа ағындар деректерді өшірмей қосылады',
            import_mode_replace_desc: 'Ағымдағы ағындар мен тағайындаулар импорт алдында жойылады',
            import_drop_title: 'Файлды таңдау (.xlsx, .csv)',
            import_drop_sub: 'Құрылғыдан кестені таңдау үшін басыңыз',
            import_template_action: 'Кесте үлгісін жүктеп алу (.csv)',
            import_paste_toggle: 'Жолдарды мәтін түрінде қою',
            import_paste_ph: 'Семестр | Пән | Топ | Кредит | Оқытушы',
            import_run_btn: 'Мәтінді импорттау',
            import_done: 'Импортталды',
            import_uploading: 'Файл импортталуда...',
            import_dev_tools: 'Тестілеу үшін:',
            reset_empty_btn: 'Базаны тазалау',
            reset_demo_btn: 'Демо-деректер',
            reset_confirm_empty: 'Кафедра базасын толық тазалауға сенімдісіз бе? Барлық ағындар мен тағайындаулар өшіріледі.',
            reset_confirm_demo: 'Демонстрациялық жүктеме деректерін жүктеу керек пе?',
            setup_box_title: 'Кафедраны баптау',
            setup_box_desc: 'Жұмыс кеңістігін іске қосу үшін деректерді енгізіңіз.',
            setup_dept_ph: 'Кафедра атауы (мыс. ЕТ ЖМ)',
            setup_fio_ph: 'Аты-жөніңіз (мыс. Бояров Б.М.)',
            setup_clean_lbl: 'Таза база (өз Excel файлын жүктеу үшін)',
            setup_start_btn: 'Кафедраны іске қосу',
            copy_all_invites: 'Барлық сілтеме',
            all_invites_copied: 'Сілтемелер көшірілді',
        },
    };

    const state = {
        lang: document.documentElement.lang === 'kk' ? 'kk' : 'ru',
        authStatus: 'loading',
        user: null,
        department: { norm_credits: 65, academic_year: '2022–2023', name_ru: '', name_kk: '' },
        perms: new Set(),
        dlToken: '',
        devCanSwitch: false,
        devUsers: [],
        unlinkedInfo: null,
        onbTab: 'teacher',
        onbMode: 'clean',
        streams: [],
        teachers: [],
        suggestions: [],
        inboxPending: 0,
        inboxItems: null,
        usersList: null,
        home: null,
        tab: 'streams',
        hubTab: 'reports',
        streamFilter: 'all',
        streamStatus: 'all',
        streamSem: '',
        streamSplit: false,
        balTab: 'recs',
        a4Zoom: 1,
        teacherFilter: 'all',
        search: '',
        bulkMode: false,
        bulkScope: null,
        bulkIds: new Set(),
        sheetOpen: false,
        sheetCtx: null,
        sheetStack: [],
        savedAppScroll: null,
        a4Open: false,
        a4PdfUrl: '',
        a4PdfName: '',
        a4RefWidth: 820,
        lastUndo: null,
        toastTimer: null,
    };

    const tr = (k) => DICT[state.lang]?.[k] || DICT.ru[k] || k;
    const roleName = (r, full = false) => {
        if (r === 'admin') return tr(full ? 'role_admin_full' : 'role_admin');
        if (r === 'viewer') return tr(full ? 'role_viewer_full' : 'role_viewer');
        return tr(full ? 'role_teacher_full' : 'role_teacher');
    };
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
    const fmt = (n) => {
        const v = Math.round(Number(n || 0) * 10) / 10;
        return Number.isInteger(v) ? String(v) : v.toFixed(1);
    };

    async function api(path, opts = {}) {
        const headers = { ...(opts.headers || {}) };
        if (INIT_DATA) headers['X-Telegram-Init-Data'] = INIT_DATA;
        if (START_PARAM) headers['X-Telegram-Start-Param'] = START_PARAM;
        if (opts.body && typeof opts.body !== 'string') {
            headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(opts.body);
        }
        const res = await fetch(path, { ...opts, headers });
        const data = await res.json().catch(() => ({ ok: false, error: 'network' }));
        if (!res.ok || data.ok === false) {
            const err = new Error(data.error || 'error');
            err.code = data.error;
            throw err;
        }
        return data;
    }

    function applyBootstrap(data) {
        state.lang = data.lang || state.lang;
        document.documentElement.lang = state.lang;
        state.authStatus = data.auth_status;
        if (data.auth_status === 'ok') {
            state.user = data.user;
            state.department = data.department || state.department;
            state.perms = new Set(data.permissions || []);
            state.dlToken = data.dl_token || '';
            state.devCanSwitch = !!data.dev_can_switch;
            state.streams = data.streams || [];
            state.teachers = data.teachers || [];
            state.suggestions = data.suggestions || [];
            state.inboxPending = data.inbox_pending || 0;
            state.home = data.home || null;
            if (state.user.role === 'viewer' && (state.tab === 'balance' || state.tab === 'hub')) {
                state.tab = 'reports';
            }
        } else if (data.auth_status === 'unlinked') {
            state.unlinkedInfo = data.info;
        } else {
            state.devUsers = data.dev_users || [];
        }
        renderAll();
    }

    function renderAll() {
        renderHeader();
        renderMain();
        renderTabBar();
        renderBulkBar();
        // Sticky section headers sit right under the search/filter bar.
        requestAnimationFrame(() => {
            const tb = document.getElementById('appTopbar');
            const h = tb && tb.style.display !== 'none' ? tb.offsetHeight : 0;
            document.documentElement.style.setProperty('--topbar-h', `${h}px`);
        });
    }

    function getInitials(name) {
        const clean = (name || '').replace(/\s*\(.*?\)\s*/g, '').trim();
        const parts = clean.split(/[\s.]+/).filter(Boolean);
        if (!parts.length) return 'U';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }

    function getMyAvatarHtml(cls = 'tab-avatar') {
        const tgUser = tg?.initDataUnsafe?.user;
        const photoUrl = tgUser?.photo_url;
        const displayName = (state.user?.teacher_short_name || state.user?.full_name || tgUser?.first_name || 'U').replace(/\s*\(.*?\)\s*/g, '');
        if (photoUrl) {
            return `<img src="${esc(photoUrl)}" class="${cls}" alt="">`;
        }
        return `<span class="${cls}">${esc(getInitials(displayName))}</span>`;
    }

    function renderLangSwitch(cls = '') {
        const cur = state.lang === 'kk' ? 'kk' : 'ru';
        return `
        <div class="seg-lang ${cls}" role="group" aria-label="Language" data-active="${cur}">
            <span class="seg-lang-thumb"></span>
            <button type="button" data-lang="ru" class="${cur === 'ru' ? 'active' : ''}">
                <span class="lang-flag">🇷🇺</span>
                <span class="lang-code">RU</span>
            </button>
            <button type="button" data-lang="kk" class="${cur === 'kk' ? 'active' : ''}">
                <span class="lang-flag">🇰🇿</span>
                <span class="lang-code">KZ</span>
            </button>
        </div>`;
    }

    function renderProfileHero() {
        if (!state.user) return '';
        const tgUser = tg?.initDataUnsafe?.user;
        const rawName = (state.user.teacher_short_name || state.user.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
        const uname = state.user.username || tgUser?.username || '';
        const isAdmin = state.user.role === 'admin';
        const d = state.department || {};
        const editSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="M15 5l4 4"/></svg>`;
        return `
        <div class="profile-hero">
            <div class="profile-top">
                ${getMyAvatarHtml('avatar-lg')}
                <div class="profile-meta">
                    <div class="row-between">
                        <div class="profile-name">${esc(rawName)}</div>
                        <button type="button" class="sec-icon-btn profile-edit-btn" data-action="open-my-profile-edit" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>
                    </div>
                    <div class="profile-sub">
                        <span class="pill pill-lec">${esc(roleName(state.user.role, true))}</span>
                        ${uname ? `<span>@${esc(uname)}</span>` : ''}
                        ${state.devCanSwitch ? `<button class="link-btn t-xs" id="identityPill">DEV ▾</button>` : ''}
                    </div>
                </div>
            </div>
            <div class="profile-settings">
                <div class="setting-row">
                    <span class="muted">${esc(tr('lang_lbl'))}</span>
                    ${renderLangSwitch()}
                </div>
                ${isAdmin ? `
                <div class="setting-row" style="cursor:pointer;" data-action="open-dept-sheet">
                    <span class="muted">${esc(tr('dept_lbl'))}</span>
                    <span class="c-accent fw-6 num">${esc(d.academic_year || '2022-2023')} · ${fmt(d.norm_credits || 65)} ${esc(tr('cr'))} ›</span>
                </div>
                <div class="setting-row" style="cursor:pointer;" data-action="open-import-sheet">
                    <span class="muted">${esc(tr('import_row_lbl'))}</span>
                    <span class="c-accent fw-6">${esc(tr('import_row_btn'))} ›</span>
                </div>` : ''}
                <div class="setting-row" style="cursor:pointer;" data-action="logout-me">
                    <span class="muted">${esc(tr('logout_btn'))}</span>
                    <span style="color:var(--err);font-weight:600;">${esc(tr('logout_action'))} ›</span>
                </div>
            </div>
        </div>`;
    }

    function renderHeader() {
        const topbar = document.getElementById('appTopbar');
        const toolbar = document.getElementById('topToolbar');
        const showToolbar = state.authStatus === 'ok'
            && state.perms.has('view_all')
            && (state.tab === 'streams' || state.tab === 'teachers');
        if (topbar) topbar.style.display = showToolbar ? 'block' : 'none';
        if (toolbar) toolbar.style.display = showToolbar ? 'block' : 'none';
        document.documentElement.style.setProperty('--screen-top-pad', showToolbar ? '0px' : 'var(--safe-top)');
        if (!showToolbar) return;

        const input = document.getElementById('searchInput');
        input.placeholder = state.tab === 'streams' ? tr('search_streams') : tr('search_teachers');
        if (input.value !== state.search) input.value = state.search;
        document.getElementById('searchClear').style.display = state.search ? 'block' : 'none';

        // One compact segmented row per tab — no horizontally scrolling chip strips
        // (they drifted diagonally under the finger and ate vertical space).
        const chipsEl = document.getElementById('filterChips');
        const filterBtn = document.getElementById('filterBtn');
        const seg = (defs, cur, action) => `
            <div class="segmented filter-seg">
                ${defs.map(([k, lbl, cnt]) => `
                    <button type="button" class="${cur === k ? 'active' : ''}" data-action="${action}" data-val="${k}">
                        <span>${esc(lbl)}</span><span class="seg-count num">${cnt}</span>
                    </button>`).join('')}
            </div>`;

        if (state.tab === 'streams') {
            const free = state.streams.filter((s) => s.status !== 'full').length;
            chipsEl.className = 'filter-row';
            chipsEl.innerHTML = seg([
                ['all', tr('f_all'), state.streams.length],
                ['free', tr('f_free'), free],
                ['assigned', tr('f_assigned'), state.streams.length - free],
            ], state.streamStatus, 'stream-status');
            if (filterBtn) {
                filterBtn.style.display = '';
                document.getElementById('filterDot').style.display = (state.streamSem || state.streamSplit) ? 'block' : 'none';
            }
        } else {
            if (filterBtn) filterBtn.style.display = 'none';
            const staff = state.teachers.filter((t) => !t.is_vacancy);
            chipsEl.className = 'filter-row';
            chipsEl.innerHTML = seg([
                ['all', tr('tf_all'), state.teachers.length],
                ['staff', tr('tf_staff'), staff.length],
                ['vacancy', tr('tf_vac'), state.teachers.length - staff.length],
                ['imbalance', tr('tf_imb_short'), staff.filter((t) => t.status === 'overload' || t.status === 'underload').length],
            ], state.teacherFilter, 'teacher-filter');
        }
    }

    function filteredStreams() {
        const q = state.search.toLowerCase().trim();
        return state.streams.filter((s) => {
            if (q) {
                const hay = `${s.discipline} ${s.groups} ${s.allocations.map((a) => `${a.short_name} ${a.code}`).join(' ')}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (state.streamStatus === 'free' && s.status === 'full') return false;
            if (state.streamStatus === 'assigned' && s.status !== 'full') return false;
            if (state.streamSem && String(s.semester) !== String(state.streamSem)) return false;
            if (state.streamSplit && !s.is_split) return false;
            return true;
        });
    }

    // Cascade entrance only when the "view" really changes (tab / filter / segment),
    // never on data refreshes — so assigning a stream does not make the list flicker.
    let lastViewKey = '';
    function viewKey() {
        return [state.authStatus, state.tab, state.hubTab, state.balTab, state.streamStatus,
            state.streamSem, state.streamSplit ? 'sp' : '', state.teacherFilter].join('|');
    }
    function playEntrance(el) {
        const kids = el.querySelectorAll('.card, .swipe-card, .kpi-box, .hero-card, .dash-card, .profile-hero, .segmented, .ios-group');
        const n = Math.min(kids.length, 14);
        for (let i = 0; i < kids.length; i++) kids[i].style.setProperty('--i', Math.min(i, n));
        el.classList.remove('animate');
        void el.offsetWidth; // restart CSS animation
        el.classList.add('animate');
    }

    function renderMain() {
        const scroller = document.getElementById('appScroll');
        const prevScroll = scroller ? scroller.scrollTop : 0;
        const el = document.getElementById('mainScreen');
        if (state.authStatus === 'loading') {
            el.innerHTML = `<div style="padding-top:6px;">
                <div class="sk-box sk-card"></div>
                <div class="sk-box sk-card"></div>
                <div class="sk-box sk-card"></div>
                <div class="sk-box sk-card"></div>
            </div>`;
            return;
        }
        if (state.authStatus === 'unlinked') { el.innerHTML = renderUnlinkedScreen(); return; }
        if (state.authStatus !== 'ok') { el.innerHTML = renderDevLoginScreen(); return; }
        if (!state.perms.has('view_all')) { el.innerHTML = renderTeacherHomeScreen(); }
        else if (state.tab === 'streams') el.innerHTML = renderStreamsView();
        else if (state.tab === 'teachers') el.innerHTML = renderTeachersView();
        else if (state.tab === 'balance') el.innerHTML = renderBalanceView();
        else el.innerHTML = renderHubView();
        if (scroller && prevScroll > 0) scroller.scrollTop = prevScroll;

        const key = viewKey();
        if (key !== lastViewKey) {
            lastViewKey = key;
            playEntrance(el);
        } else {
            el.classList.remove('animate');
        }
    }

    function renderStreamsView() {
        const list = filteredStreams();
        const canAssign = state.perms.has('assign');

        const activeTags = [];
        if (state.streamSem) activeTags.push(`${state.streamSem} ${tr('sem')} ×`);
        if (state.streamSplit) activeTags.push(`${tr('f_split')} ×`);
        const tagsHtml = activeTags.map((t) =>
            `<button type="button" class="filter-pill" data-action="clear-stream-filters">${esc(t)}</button>`
        ).join('');

        const plusSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        const inStreamBulk = state.bulkMode && state.bulkScope === 'streams';
        const allVisSelected = list.length > 0 && list.every((s) => state.bulkIds.has(s.id));

        let topStrip = '';
        if (canAssign && inStreamBulk) {
            const selCnt = state.bulkIds.size;
            topStrip = `<div class="section-bar bulk-bar-top">
                <div class="section-left">
                    <button type="button" class="select-all-btn ${allVisSelected ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allVisSelected ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                        <span class="select-all-box">${allVisSelected ? '✓' : ''}</span>
                        <span class="num t-xs muted"><strong class="c-accent">${selCnt}</strong> / ${list.length}</span>
                    </button>
                </div>
            </div>`;
        } else {
            topStrip = `<div class="section-bar">
                <div class="section-left">
                    <span class="num">${esc(tr('streams_found'))}: <strong>${list.length}</strong></span>
                    ${tagsHtml}
                </div>
                ${canAssign ? `
                <button type="button" class="sec-icon-btn" data-action="open-stream-form" aria-label="${esc(tr('add_stream'))}">
                    ${plusSvg}
                </button>` : ''}
            </div>`;
        }

        if (!list.length) {
            return `${topStrip}<div class="empty-state">${esc(tr('nothing_found'))}</div>`;
        }

        const semOrder = [...new Set(list.map((s) => s.semester))].sort((a, b) => a - b);
        const showGroupHeaders = semOrder.length > 1;
        const trashSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;

        const renderStreamCard = (s) => {
            const sel = inStreamBulk && state.bulkIds.has(s.id);
            let allocHtml = '';
            if (!s.allocations.length) {
                allocHtml = `<span class="pill pill-free"><span class="dot dot-err"></span>${esc(tr('unassigned'))} · ${fmt(s.credits)} ${esc(tr('cr'))}</span>${canAssign && !inStreamBulk ? `<span class="assign-cta">+ ${esc(tr('assign_1tap'))}</span>` : ''}`;
            } else {
                const shown = s.allocations.slice(0, 2);
                const hiddenCnt = s.allocations.length - shown.length;
                allocHtml = shown.map((a) => `
                    <span class="teacher-chip ${a.is_vacancy ? 'vacancy' : ''}">
                        <span class="dot ${a.is_vacancy ? 'dot-warn' : 'dot-ok'}"></span>
                        ${esc(a.short_name)}${s.is_split || s.status === 'partial' ? ` · <span class="num">${fmt(a.credits)}</span>` : ''}
                    </span>`).join('');
                if (hiddenCnt > 0) {
                    allocHtml += `<span class="teacher-chip num c-accent">+${hiddenCnt} ${esc(tr('more_teachers'))}</span>`;
                }
                if (s.remaining > 0.05) {
                    allocHtml += `<span class="pill pill-free">+${fmt(s.remaining)} ${esc(tr('free_rem'))}</span>`;
                }
            }
            return `
            <article class="swipe-card ${sel ? 'selected' : ''}" data-sid="${s.id}">
                ${canAssign ? `
                <button type="button" class="swipe-del-btn" data-action="swipe-del-stream" data-id="${s.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="stream-cell ${canAssign ? 'tap' : ''}" ${canAssign ? 'data-swipeable="1" data-selectable="1" data-scope="streams"' : ''} data-action="open-stream" data-id="${s.id}">
                    <div class="stream-row">
                        ${inStreamBulk ? `<div class="bulk-check">${sel ? '✓' : ''}</div>` : ''}
                        <div class="stream-body">
                            <div class="stream-head">
                                <div class="stream-title">${esc(s.discipline)}</div>
                                <span class="pill ${s.with_lecture ? 'pill-lec' : 'pill-lab'}">${esc(s.with_lecture ? tr('lec_badge') : tr('lab_badge'))}</span>
                            </div>
                            <div class="stream-groups">${esc(s.groups)}</div>
                            <div class="meta-line num">
                                <span><strong>${fmt(s.credits)}</strong> ${esc(tr('cr'))} · ${s.hours} ${esc(tr('hr'))}</span>
                                ${!showGroupHeaders ? `<span>· ${s.semester} ${esc(tr('sem'))}</span>` : ''}
                                ${s.level >= 1 ? `<span class="pill pill-mag">${esc(tr('mag_badge'))}</span>` : ''}
                            </div>
                            <div class="alloc-footer">
                                <div class="alloc-chips">${allocHtml}</div>
                                ${canAssign && !inStreamBulk ? `<span class="ios-chev">›</span>` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            </article>`;
        };

        const bodyHtml = showGroupHeaders
            ? semOrder.map((sem) => {
                const items = list.filter((s) => s.semester === sem);
                return `<section class="list-section">
                    <div class="sticky-head"><span>${sem} ${esc(tr('sem'))}</span><span class="num">${items.length}</span></div>
                    ${items.map(renderStreamCard).join('')}
                </section>`;
            }).join('')
            : list.map(renderStreamCard).join('');

        return topStrip + bodyHtml;
    }

    function filteredTeachers() {
        const q = state.search.toLowerCase().trim();
        return state.teachers.filter((t) => {
            if (q && !`${t.short_name} ${t.full_name} ${t.code} ${t.position} ${t.competencies}`.toLowerCase().includes(q)) return false;
            if (state.teacherFilter === 'staff') return !t.is_vacancy;
            if (state.teacherFilter === 'vacancy') return t.is_vacancy;
            if (state.teacherFilter === 'imbalance') return !t.is_vacancy && (t.status === 'overload' || t.status === 'underload');
            if (state.teacherFilter !== 'all') return !t.is_vacancy && t.status === state.teacherFilter;
            return true;
        });
    }

    function renderTeachersView() {
        const canAssign = state.perms.has('assign');
        const list = filteredTeachers();

        const inTeacherBulk = state.bulkMode && state.bulkScope === 'teachers';
        const allVisSelected = list.length > 0 && list.every((t) => state.bulkIds.has(t.id));
        const plusSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        const topBar = (canAssign && inTeacherBulk)
            ? `<div class="section-bar bulk-bar-top">
                <div class="section-left">
                    <button type="button" class="select-all-btn ${allVisSelected ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allVisSelected ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                        <span class="select-all-box">${allVisSelected ? '✓' : ''}</span>
                        <span class="num t-xs muted"><strong class="c-accent">${state.bulkIds.size}</strong> / ${list.length}</span>
                    </button>
                </div>
            </div>`
            : `<div class="section-bar">
                <span class="num">${esc(tr('teachers_found'))}: <strong>${list.length}</strong></span>
                ${canAssign ? `<button type="button" class="sec-icon-btn" data-action="open-teacher-form" aria-label="${esc(tr('add_teacher'))}">${plusSvg}</button>` : ''}
            </div>`;

        if (!list.length) return topBar + `<div class="empty-state">${esc(tr('nothing_found'))}</div>`;

        const trashSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;

        return topBar + list.map((t) => {
            const sel = inTeacherBulk && state.bulkIds.has(t.id);
            const color = t.is_vacancy ? 'var(--warn)'
                : (t.status === 'overload' ? 'var(--err)' : (t.status === 'underload' ? 'var(--warn)' : 'var(--ok)'));
            const badgeHtml = t.is_pool
                ? `<span class="pill pill-mag">${esc(tr('pool_badge'))}</span>`
                : (t.is_vacancy
                    ? `<span class="pill pill-vac">${esc(tr('vac_badge'))}</span>`
                    : '');
            return `
            <article class="swipe-card ${sel ? 'selected' : ''}" data-tid="${t.id}">
                ${canAssign ? `
                <button type="button" class="swipe-del-btn" data-action="swipe-del-teacher" data-id="${t.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="teacher-cell" ${canAssign ? 'data-swipeable="1" data-selectable="1" data-scope="teachers"' : ''} data-action="open-teacher" data-id="${t.id}">
                    <div class="stream-row">
                        ${inTeacherBulk ? `<div class="bulk-check">${sel ? '✓' : ''}</div>` : ''}
                        <div class="stream-body">
                            <div class="row-start">
                                <div>
                                    <div class="t-md" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                        <span>${esc(t.short_name)}</span>
                                        ${badgeHtml}
                                    </div>
                                    <div class="t-sm muted">${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))}</div>
                                </div>
                                <div style="text-align:right;" class="num">
                                    <span class="t-md fw-7" style="color:${color};">${fmt(t.year)}</span>
                                    <span class="t-xs muted"> / ${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </div>
                            </div>
                            <div class="meter"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
                            <div class="row-between t-xs muted num">
                                <span>I: ${fmt(t.sem1)} · II: ${fmt(t.sem2)} ${esc(tr('cr'))}</span>
                                <span class="fw-6" style="color:${color};">${t.percent}% (${t.free >= 0 ? '+' : ''}${fmt(t.free)}) ›</span>
                            </div>
                        </div>
                    </div>
                </div>
            </article>`;
        }).join('');
    }

    function renderBalanceDashboard() {
        const staff = state.teachers.filter((t) => !t.is_vacancy);
        const totalCr = state.streams.reduce((a, s) => a + s.credits, 0);
        const assignedCr = state.streams.reduce(
            (a, s) => a + s.allocations.reduce((x, al) => x + Number(al.credits || 0), 0), 0);
        const pct = totalCr ? Math.min(100, Math.round((assignedCr / totalCr) * 100)) : 0;
        const normCnt = staff.filter((t) => t.status !== 'overload' && t.status !== 'underload').length;
        const imbalanceCnt = staff.filter((t) => t.status === 'overload' || t.status === 'underload').length;
        const vacCnt = state.teachers.filter((t) => t.is_vacancy && !t.is_pool).length;
        const R = 27, C = 2 * Math.PI * R;
        const ringColor = pct >= 95 ? 'var(--ok)' : (pct >= 70 ? 'var(--warn)' : 'var(--err)');
        const title = pct >= 100 ? tr('bal_closed') : tr('bal_assigned_title');
        const sub = `${fmt(assignedCr)} / ${fmt(totalCr)} ${tr('cr')} · ${imbalanceCnt ? `${imbalanceCnt} ${tr('bal_imbalance_sub')}` : tr('bal_balanced_sub')}`;

        return `
        <div class="dash-card">
            <div class="dash-top">
                <div class="dash-ring">
                    <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
                        <circle cx="34" cy="34" r="${R}" class="ring-bg"/>
                        <circle cx="34" cy="34" r="${R}" class="ring-fg" stroke="${ringColor}"
                            stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"
                            style="--ring-c:${C.toFixed(1)}"/>
                    </svg>
                    <div class="ring-val num">${pct}%</div>
                </div>
                <div class="dash-info">
                    <div class="t-lg">${esc(title)}</div>
                    <div class="t-sm muted num">${esc(sub)}</div>
                </div>
            </div>
            <div class="dash-stats num">
                <button type="button" class="dash-stat" data-action="goto-teachers-filter" data-val="staff">
                    <div class="dash-stat-val">${normCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_norm'))}</div>
                </button>
                <button type="button" class="dash-stat" data-action="bal-tab" data-val="attn">
                    <div class="dash-stat-val ${imbalanceCnt ? 'c-warn' : ''}">${imbalanceCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_imbalance'))}</div>
                </button>
                <button type="button" class="dash-stat" data-action="goto-teachers-filter" data-val="vacancy">
                    <div class="dash-stat-val">${vacCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_vac'))}</div>
                </button>
            </div>
        </div>`;
    }

    function renderBalanceAttention() {
        const bad = state.teachers
            .filter((t) => !t.is_vacancy && (t.status === 'underload' || t.status === 'overload'))
            .sort((a, b) => Math.abs(b.free) - Math.abs(a.free));
        const unassigned = state.streams.filter((s) => s.status === 'free').length;

        const unassignedRow = unassigned ? `
            <div class="card tap row-between" data-action="goto-free-streams">
                <div>
                    <div class="t-md">${esc(tr('bal_unassigned_streams'))}</div>
                    <div class="t-xs muted">${esc(tr('bal_open_list'))}</div>
                </div>
                <span class="pill pill-free num">${unassigned}</span>
            </div>` : '';

        if (!bad.length && !unassigned) {
            return `<div class="empty-state">${esc(tr('bal_empty'))}</div>`;
        }
        const rows = bad.map((t) => {
            const over = t.status === 'overload';
            const color = over ? 'var(--err)' : 'var(--warn)';
            return `
            <div class="card tap" data-action="open-teacher" data-id="${t.id}">
                <div class="row-between">
                    <div class="t-md">${esc(t.short_name)}</div>
                    <span class="t-md fw-7 num" style="color:${color};">${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('cr'))}</span>
                </div>
                <div class="meter"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
                <div class="row-between t-xs muted num">
                    <span>${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))}</span>
                    <span style="color:${color};font-weight:600;">${t.percent}% ›</span>
                </div>
            </div>`;
        }).join('');
        return unassignedRow + rows;
    }

    function renderBalanceView() {
        const imbalanceCnt = state.teachers.filter((t) => !t.is_vacancy && (t.status === 'overload' || t.status === 'underload')).length;
        const seg = `
        <div class="segmented">
            <button class="${state.balTab === 'recs' ? 'active' : ''}" data-action="bal-tab" data-val="recs">
                ${esc(tr('bal_tab_recs'))}${state.suggestions.length ? ` (${state.suggestions.length})` : ''}
            </button>
            <button class="${state.balTab === 'attn' ? 'active' : ''}" data-action="bal-tab" data-val="attn">
                ${esc(tr('bal_tab_attn'))}${imbalanceCnt ? ` (${imbalanceCnt})` : ''}
            </button>
        </div>`;
        const kpi = renderBalanceDashboard() + seg;
        if (state.balTab === 'attn') return kpi + renderBalanceAttention();

        if (!state.suggestions.length) {
            return kpi + `<div class="empty-state">${esc(tr('bal_empty'))}</div>`;
        }

        const headerStrip = `
        <div class="section-bar">
            <span class="num">${esc(tr('bal_recs_count'))}: ${state.suggestions.length}</span>
            <button class="link-btn" data-action="apply-all-plan">${esc(tr('bal_apply_all_short'))}</button>
        </div>`;

        const cards = state.suggestions.map((sg, idx) => {
            const s = sg.stream;
            const c = sg.candidate;
            const ft = sg.from_teacher;
            const fromHtml = ft
                ? `<span class="${ft.status === 'overload' ? 'c-warn' : 'muted'}">${esc(ft.short_name)} (${ft.percent}%)</span> → `
                : `<span class="c-warn">${esc(tr('unassigned'))}</span> → `;
            const why = (c.reasons || []).map(reasonText).filter(Boolean).join(' · ');
            const candBefore = `${fmt(c.year)} ${esc(tr('cr'))} (${c.percent ?? Math.round((c.year / (c.target || 1)) * 100)}%)`;
            const candAfter = `${fmt(c.after_year ?? (c.year + sg.credits))} ${esc(tr('cr'))} (${c.after_percent ?? Math.round(((c.year + sg.credits) / (c.target || 1)) * 100)}%)`;
            const donorRow = ft ? `
                <div class="bal-effect-row num">
                    <span class="muted">${esc(ft.short_name)}</span>
                    <span>${fmt(ft.year)} (${ft.percent}%) → <strong class="c-ok">${fmt(ft.after_year ?? (ft.year - sg.credits))} (${ft.after_percent ?? Math.round(((ft.year - sg.credits) / (ft.target || 1)) * 100)}%)</strong></span>
                </div>` : '';
            return `
            <article class="card">
                <div class="stream-head">
                    <div class="stream-title">${esc(s.discipline)}</div>
                    <span class="t-xs muted num">${c.score}%</span>
                </div>
                <div class="stream-groups">${esc(s.groups)} · ${fmt(sg.credits)} ${esc(tr('cr'))} · ${s.semester} ${esc(tr('sem'))}</div>
                <div class="t-sm" style="margin:8px 0 4px;">
                    ${fromHtml}<strong>${esc(c.short_name)}</strong>
                    <span class="muted t-xs num">(+${fmt(c.free)})</span>
                </div>
                <div class="bal-effect">
                    ${donorRow}
                    <div class="bal-effect-row num">
                        <span class="muted">${esc(c.short_name)}</span>
                        <span>${candBefore} → <strong class="c-accent">${candAfter}</strong></span>
                    </div>
                </div>
                ${why ? `<div class="why-line t-xs">${esc(why)}</div>` : ''}
                <button class="btn btn-soft btn-block" data-action="apply-one-sug" data-idx="${idx}">
                    ${esc(tr('bal_transfer_short'))} ${fmt(sg.credits)} ${esc(tr('cr'))} → ${esc(c.short_name)}
                </button>
            </article>`;
        }).join('');

        return kpi + headerStrip + cards;
    }

    function renderHubView() {
        const isAdmin = state.user.role === 'admin';
        const profileHero = renderProfileHero();
        const seg = isAdmin ? `
            <div class="segmented">
                <button class="${state.hubTab === 'inbox' ? 'active' : ''}" data-action="hub-tab" data-val="inbox">
                    ${esc(tr('hub_inbox'))}${state.inboxPending ? ` (${state.inboxPending})` : ''}
                </button>
                <button class="${state.hubTab === 'reports' ? 'active' : ''}" data-action="hub-tab" data-val="reports">${esc(tr('hub_reports'))}</button>
                <button class="${state.hubTab === 'access' ? 'active' : ''}" data-action="hub-tab" data-val="access">${esc(tr('hub_access'))}</button>
            </div>` : '';

        if (!isAdmin || state.hubTab === 'reports') return profileHero + seg + renderReportsPane();
        if (state.hubTab === 'inbox') return profileHero + seg + renderInboxPane();
        return profileHero + seg + renderAccessPane();
    }

    function renderReportsPane() {
        const gsheetsUrl = `/api/tma/export/gsheets?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
        const staffOnly = state.teachers.filter((t) => !t.is_vacancy);
        const isAdmin = state.user?.role === 'admin';
        const docSvg = `<svg class="ios-row-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`;
        const tblSvg = `<svg class="ios-row-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="10" x2="9" y2="20"/></svg>`;
        const upSvg = `<svg class="ios-row-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`;

        return `
        <div class="ios-group-head">${esc(tr('docs_summary_title'))}</div>
        <div class="ios-group">
            ${isAdmin ? `
            <button type="button" class="ios-row" data-action="open-import-sheet">
                ${upSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('import_title'))}</div>
                    <div class="ios-row-sub">.xlsx, .csv · авто-создание ППС и потоков</div>
                </div>
                <span class="ios-chev">›</span>
            </button>` : ''}
            <button type="button" class="ios-row" data-action="preview-form3">
                ${docSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('open_f3_a4'))}</div>
                    <div class="ios-row-sub">${esc(tr('docs_f3_sub'))}</div>
                </div>
                <span class="ios-chev">›</span>
            </button>
            <button type="button" class="ios-row" data-action="ext-download" data-url="${esc(gsheetsUrl)}" data-fn="uniload_google_sheets.csv">
                ${tblSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('exp_gsheets'))}</div>
                    <div class="ios-row-sub">${esc(tr('docs_csv_sub'))}</div>
                </div>
                <span class="ios-chev">›</span>
            </button>
        </div>
        <div class="ios-group-head">
            <span>${esc(tr('f2_list_title'))}</span>
            <span class="num">${staffOnly.length}</span>
        </div>
        <div class="ios-group">
            ${staffOnly.map((t) => `
                <button type="button" class="ios-row" data-action="preview-form2" data-id="${t.id}">
                    <div class="ios-row-body">
                        <div class="ios-row-title">${esc(t.short_name)}</div>
                        <div class="ios-row-sub">${esc(t.position)} · ${t.rate} ${esc(tr('rate_short'))}</div>
                    </div>
                    <span class="ios-chev">›</span>
                </button>`).join('')}
        </div>`;
    }

    function renderInboxPane() {
        if (!state.inboxItems) { loadInbox(); return `<div class="empty-state">…</div>`; }
        if (!state.inboxItems.length) return `<div class="empty-state">${esc(tr('inbox_empty'))}</div>`;
        return state.inboxItems.map((r) => {
            const isComment = r.request_type === 'comment';
            let stLbl, pillCls;
            if (isComment) {
                if (r.status === 'read' || r.status === 'approved') {
                    stLbl = tr('comment_status_read');
                    pillCls = 'pill-ok';
                } else if (r.status === 'rejected') {
                    stLbl = tr('status_rejected');
                    pillCls = 'pill-free';
                } else {
                    stLbl = tr('comment_status_new');
                    pillCls = 'pill-vac';
                }
            } else {
                stLbl = r.status === 'approved' ? tr('status_approved')
                    : (r.status === 'rejected' ? tr('status_rejected') : tr('status_pending'));
                pillCls = r.status === 'approved' ? 'pill-ok' : (r.status === 'rejected' ? 'pill-free' : 'pill-vac');
            }

            const tgBtn = r.username ? `
                <a class="btn btn-ghost btn-sm" style="flex:1;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;" href="https://t.me/${esc(r.username)}" target="_blank">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/></svg>
                    <span>${esc(tr('comment_open_tg'))}</span>
                </a>` : '';

            let actionsHtml = '';
            if (r.status === 'pending') {
                if (isComment) {
                    actionsHtml = `
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button class="btn btn-soft btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="read">
                            ✓ ${esc(tr('comment_mark_read'))}
                        </button>
                        ${tgBtn}
                    </div>`;
                } else {
                    actionsHtml = `
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button class="btn btn-ok btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="approved">${esc(tr('req_approve'))}</button>
                        <button class="btn btn-danger btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="rejected">${esc(tr('req_reject'))}</button>
                    </div>`;
                }
            } else if (isComment && tgBtn) {
                actionsHtml = `<div style="display:flex;gap:8px;margin-top:10px;">${tgBtn}</div>`;
            }

            return `
            <article class="card">
                <div class="stream-head">
                    <div class="t-md fw-6">
                        ${esc(r.short_name)}
                        ${isComment ? `<span class="t-xs muted" style="font-weight:normal;"> · ${esc(tr('comment_badge'))}</span>` : ''}
                    </div>
                    <span class="pill ${pillCls}">${esc(stLbl)}</span>
                </div>
                ${r.discipline ? `<div class="t-xs muted" style="margin-top:3px;">${esc(r.discipline)} (${esc(r.groups || '')})</div>` : ''}
                <div class="t-sm" style="margin-top:6px;background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;">${esc(r.message)}</div>
                ${actionsHtml}
            </article>`;
        }).join('');
    }

    function renderAccessPane() {
        if (!state.usersList) { loadUsers(); return `<div class="empty-state">…</div>`; }
        const plusSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        const copySvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
        const headBar = `
            <div class="section-bar">
                <div class="section-left">
                    <button type="button" class="sec-pill-btn" data-action="copy-all-invites">
                        ${copySvg}<span>${esc(tr('copy_all_invites'))}</span>
                    </button>
                    <span class="num">${esc(tr('teachers_found'))}: <strong>${state.usersList.length}</strong></span>
                </div>
                <button type="button" class="sec-icon-btn" data-action="open-user-form" aria-label="${esc(tr('add_user'))}">
                    ${plusSvg}
                </button>
            </div>`;

        const tgSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/></svg>`;
        const trashSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;

        return headBar + state.usersList.map((u) => {
            const cleanName = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
            const canDel = u.id !== state.user.id;

            return `
            <article class="swipe-card" data-uid="${u.id}">
                ${canDel ? `
                <button class="swipe-del-btn" data-action="del-user" data-id="${u.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="user-cell" ${canDel ? 'data-swipeable="1"' : ''}>
                    <div class="avatar-sm">
                        ${esc(getInitials(cleanName))}
                        <span class="avatar-dot ${u.linked ? 'online' : ''}"></span>
                    </div>
                    <div class="user-info">
                        <div class="user-title">${esc(cleanName)}</div>
                        <div class="user-sub">
                            <button type="button" class="role-mini" data-action="pick-user-role" data-uid="${u.id}" data-role="${esc(u.role)}">
                                ${esc(roleName(u.role))}
                            </button>
                            ${u.linked && u.username ? `<span>@${esc(u.username)}</span>` : ''}
                        </div>
                    </div>
                    <div class="user-actions">
                        ${!u.linked ? `
                            <button type="button" class="btn-invite sec-icon-btn" data-action="share-invite" data-link="${esc(u.invite_link)}" data-name="${esc(cleanName)}" aria-label="${esc(tr('share_tg'))}" title="${esc(tr('share_tg'))}">
                                ${tgSvg}
                            </button>
                        ` : (canDel ? `
                            <button class="btn btn-ghost btn-xs" data-action="unlink-user" data-id="${u.id}">${esc(tr('unlink_btn'))}</button>
                        ` : '')}
                    </div>
                </div>
            </article>`;
        }).join('');
    }

    function renderTeacherHomeScreen() {
        const h = state.home;
        const profileHero = renderProfileHero();
        if (!h) return profileHero + `<div class="empty-state">${esc(tr('nothing_found'))}</div>`;
        const t = h.teacher;
        const color = t.status === 'overload' ? 'var(--err)' : (t.status === 'underload' ? 'var(--warn)' : 'var(--ok)');

        const courses = h.streams.map((s) => `
            <article class="card">
                <div class="stream-head">
                    <div class="stream-title">${esc(s.discipline)}</div>
                    <span class="pill ${s.with_lecture ? 'pill-lec' : 'pill-lab'}">${esc(s.with_lecture ? tr('lec_badge') : tr('lab_badge'))}</span>
                </div>
                <div class="meta-line">
                    <span class="meta-tag">${esc(s.groups)}</span>
                    <span class="num"><strong>${fmt(s.my_credits)}</strong> ${esc(tr('cr'))} (${s.my_hours} ${esc(tr('hr'))})</span>
                    <span>· ${s.semester} ${esc(tr('sem'))}</span>
                </div>
            </article>`).join('');

        const myRequests = (h.requests || []).filter((x) => x.request_type === 'comment');
        const myRequestsHtml = myRequests.length ? `
            <div class="section-bar" style="margin-top:14px;"><span>${esc(tr('my_notes_title'))}</span></div>
            ${myRequests.slice(0, 5).map((r) => {
                const isRead = r.status === 'read' || r.status === 'approved';
                const st = isRead ? tr('note_status_read') : tr('note_status_pending');
                const pillCls = isRead ? 'pill-ok' : 'pill-vac';
                return `
                <div class="card" style="padding:10px 12px;margin-bottom:8px;">
                    <div class="row-between" style="margin-bottom:4px;">
                        <span class="t-xs muted">${esc(r.created_at || '')}</span>
                        <span class="pill ${pillCls}">${esc(st)}</span>
                    </div>
                    <div class="t-sm">${esc(r.message)}</div>
                </div>`;
            }).join('')}` : '';

        const editSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="M15 5l4 4"/></svg>`;
        return profileHero + `
        <div class="hero-card num">
            <div class="row-between">
                <div class="t-lg">${esc(t.full_name)}</div>
                <span class="pill ${h.confirmed_at ? 'pill-ok' : 'pill-vac'}">${esc(h.confirmed_at ? tr('status_approved') : tr('status_pending'))}</span>
            </div>
            <div class="t-sm muted" style="margin-top:2px;">${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))}</div>
            <div class="meter" style="margin:11px 0 6px;"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
            <div class="row-between t-sm">
                <span>I: ${fmt(t.sem1)} · II: ${fmt(t.sem2)} ${esc(tr('cr'))}</span>
                <strong style="color:${color};">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.hours} ${esc(tr('hr'))})</strong>
            </div>
            <button class="btn ${h.confirmed_at ? 'btn-ghost' : 'btn-ok'} btn-block" style="margin-top:12px;" data-action="confirm-my-load">
                ${esc(h.confirmed_at ? tr('my_confirmed') : tr('my_confirm_btn'))}
            </button>
        </div>
        <div class="card" style="margin-bottom:12px;">
            <div class="row-between" style="margin-bottom:6px;">
                <span class="t-xs fw-7 muted" style="text-transform:uppercase;">${esc(tr('my_profile_title'))}</span>
                <button type="button" class="sec-icon-btn profile-edit-btn" data-action="open-my-profile-edit" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>
            </div>
            <div class="t-md fw-6" style="margin-bottom:2px;">${esc(t.full_name)}</div>
            <div class="t-sm muted" style="margin-bottom:6px;">
                ${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))} (${fmt(t.target)} ${esc(tr('cr'))})
            </div>
            ${t.competencies ? `
                <div class="t-xs muted" style="margin-top:4px;">
                    <span class="fw-6">${esc(tr('lbl_comp'))}:</span> ${esc(t.competencies)}
                </div>` : `
                <div class="t-xs muted" style="margin-top:4px;font-style:italic;">
                    ${esc(tr('comp_empty_hint'))}
                </div>`}
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px;">
            <button class="btn btn-soft" style="flex:1;" data-action="open-my-profile-edit">${esc(tr('edit_my_profile_btn'))}</button>
            <button class="btn btn-ghost" style="flex:1;" data-action="open-note-sheet">${esc(tr('my_note_btn'))}</button>
            <button class="btn btn-ghost" data-action="preview-form2" data-id="${t.id}">${esc(tr('open_f2_a4'))}</button>
        </div>
        <div class="section-bar"><span>${esc(tr('my_courses'))}: ${h.streams.length}</span></div>
        ${courses || `<div class="empty-state">${esc(tr('teacher_no_streams'))}</div>`}
        ${myRequestsHtml}`;
    }

    function renderUnlinkedScreen() {
        const info = state.unlinkedInfo || {};
        const defName = (info.first_name || info.username || '').trim();
        const roleTab = state.onbTab || 'teacher';
        const mode = state.onbMode || 'clean';

        const keySvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>`;
        const deptSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/></svg>`;

        const headerHtml = `
        <div class="onb-header">
            <div class="onb-brand-wrap">
                <div class="onb-brand">UniLoad</div>
                <div class="onb-subtitle">${esc(tr('onb_subtitle'))}</div>
            </div>
            ${renderLangSwitch()}
        </div>
        <div class="segmented" style="margin-bottom:18px;">
            <button type="button" class="${roleTab === 'teacher' ? 'active' : ''}" data-action="onb-tab" data-val="teacher">
                ${esc(tr('onb_role_teacher'))}
            </button>
            <button type="button" class="${roleTab === 'head' ? 'active' : ''}" data-action="onb-tab" data-val="head">
                ${esc(tr('onb_role_head'))}
            </button>
        </div>`;

        if (roleTab === 'teacher') {
            return headerHtml + `
            <div class="card onb-card">
                <div class="onb-card-head">
                    <span class="onb-card-icon">${keySvg}</span>
                    <div>
                        <div class="onb-card-title">${esc(tr('unlinked_title'))}</div>
                        <div class="onb-card-desc">${esc(tr('unlinked_desc'))}</div>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('onb_invite_lbl'))}</label>
                    <input id="inviteCodeInput" class="field-input" placeholder="${esc(tr('invite_ph'))}">
                </div>
                <button type="button" class="btn btn-primary btn-block btn-lg" data-action="redeem-invite">${esc(tr('invite_btn'))}</button>
                <div class="onb-hint">${esc(tr('invite_hint'))}</div>
            </div>`;
        }

        return headerHtml + `
        <div class="card onb-card">
            <div class="onb-card-head">
                <span class="onb-card-icon">${deptSvg}</span>
                <div>
                    <div class="onb-card-title">${esc(tr('setup_box_title'))}</div>
                    <div class="onb-card-desc">${esc(tr('setup_box_desc'))}</div>
                </div>
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_fio_lbl'))}</label>
                <input id="setupFioInput" class="field-input" value="${esc(defName)}" placeholder="${esc(tr('setup_fio_ph'))}">
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_dept_lbl'))}</label>
                <input id="setupDeptInput" class="field-input" placeholder="${esc(tr('setup_dept_ph'))}">
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_mode_lbl'))}</label>
                <div class="onb-mode-grid">
                    <button type="button" class="onb-mode-opt ${mode === 'clean' ? 'active' : ''}" data-action="onb-mode" data-val="clean">
                        <span class="onb-radio"></span>
                        <div class="onb-mode-body">
                            <div class="onb-mode-title">${esc(tr('onb_mode_clean'))}</div>
                            <div class="onb-mode-desc">${esc(tr('onb_mode_clean_sub'))}</div>
                        </div>
                    </button>
                    <button type="button" class="onb-mode-opt ${mode === 'demo' ? 'active' : ''}" data-action="onb-mode" data-val="demo">
                        <span class="onb-radio"></span>
                        <div class="onb-mode-body">
                            <div class="onb-mode-title">${esc(tr('onb_mode_demo'))}</div>
                            <div class="onb-mode-desc">${esc(tr('onb_mode_demo_sub'))}</div>
                        </div>
                    </button>
                </div>
            </div>
            <button type="button" class="btn btn-primary btn-block btn-lg" data-action="setup-workspace">${esc(tr('setup_start_btn'))}</button>
            ${info.setup_available ? `
                <button type="button" class="onb-demo-link" data-action="claim-admin">
                    ${esc(tr('claim_admin_btn'))}
                </button>` : ''}
        </div>`;
    }

    function renderDevLoginScreen() {
        if (!state.devUsers.length) {
            return `<div class="card">Откройте приложение через Telegram.</div>`;
        }
        return `
        <div class="card" style="margin-bottom:12px;">
            <div class="t-lg" style="margin-bottom:4px;">${esc(tr('dev_title'))}</div>
            <div class="t-sm muted">${esc(tr('dev_desc'))}</div>
        </div>` + state.devUsers.map((u) => `
        <div class="card tap row-between" data-action="dev-pick" data-id="${u.id}">
            <div>
                <div class="t-md">${esc(u.full_name)}</div>
                <div class="t-xs muted">${esc(roleName(u.role, true))}</div>
            </div>
            <span class="c-accent fw-6 t-sm">→</span>
        </div>`).join('');
    }

    function renderTabBar() {
        const nav = document.getElementById('bottomTabBar');
        if (state.authStatus !== 'ok' || !state.perms.has('view_all')) {
            nav.style.display = 'none';
            return;
        }
        nav.style.display = 'flex';
        const isAdmin = state.user.role === 'admin';
        const avatarIcon = getMyAvatarHtml('tab-avatar');
        const tabs = isAdmin ? [
            ['streams', tr('tab_streams'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`],
            ['teachers', tr('tab_teachers'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M16 14.5c2.5.3 4.5 1.8 4.5 4.5"/></svg>`],
            ['balance', tr('tab_balance'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`, state.suggestions.length],
            ['hub', tr('tab_hub'), avatarIcon, state.inboxPending],
        ] : [
            ['streams', tr('tab_streams'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`],
            ['teachers', tr('tab_teachers'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/></svg>`],
            ['reports', tr('tab_reports'), avatarIcon],
        ];
        nav.innerHTML = tabs.map(([id, lbl, icon, badge]) => `
            <button class="tab-btn ${state.tab === id ? 'active' : ''}" data-action="switch-tab" data-tab="${id}">
                ${icon}
                <span>${esc(lbl)}</span>
                ${badge ? `<span class="tab-badge num">${badge}</span>` : ''}
            </button>`).join('');
    }

    function enterBulkMode(scope, id) {
        if (!state.perms.has('assign') || !scope || !id) return;
        const numId = Number(id);
        if (!numId) return;
        if (!state.bulkMode || state.bulkScope !== scope) {
            state.bulkMode = true;
            state.bulkScope = scope;
            state.bulkIds.clear();
            state.bulkIds.add(numId);
        } else if (state.bulkIds.has(numId)) {
            state.bulkIds.delete(numId);
            if (!state.bulkIds.size) {
                state.bulkMode = false;
                state.bulkScope = null;
            }
        } else {
            state.bulkIds.add(numId);
        }
        if (scope === 'teacher-streams') {
            renderSheet();
            renderBulkBar();
        } else {
            renderAll();
        }
    }

    function exitBulkMode(rerender = true) {
        if (!state.bulkMode && !state.bulkScope && !state.bulkIds.size) return;
        const prevScope = state.bulkScope;
        state.bulkMode = false;
        state.bulkScope = null;
        state.bulkIds.clear();
        if (!rerender) {
            renderBulkBar();
            return;
        }
        if (prevScope === 'teacher-streams' && state.sheetOpen) {
            renderSheet();
            renderBulkBar();
        } else {
            renderAll();
        }
    }

    function showIosConfirm(message, confirmLabel) {
        return new Promise((resolve) => {
            let el = document.getElementById('iosConfirmBackdrop');
            if (!el) {
                el = document.createElement('div');
                el.id = 'iosConfirmBackdrop';
                el.className = 'ios-confirm-backdrop';
                document.body.appendChild(el);
            }
            el.innerHTML = `
                <div class="ios-confirm-card" role="alertdialog" aria-modal="true">
                    <div class="ios-confirm-text">${esc(message)}</div>
                    <div class="ios-confirm-actions">
                        <button type="button" class="ios-confirm-del" data-ios-confirm="1">${esc(confirmLabel)}</button>
                        <button type="button" class="ios-confirm-cancel" data-ios-confirm="0">${esc(tr('cancel_btn'))}</button>
                    </div>
                </div>`;
            const finish = (ok) => {
                el.classList.remove('open');
                el.removeEventListener('click', onClick);
                resolve(ok);
            };
            const onClick = (ev) => {
                const btn = ev.target.closest('[data-ios-confirm]');
                if (btn) {
                    ev.stopPropagation();
                    finish(btn.dataset.iosConfirm === '1');
                } else if (ev.target === el) {
                    finish(false);
                }
            };
            el.addEventListener('click', onClick);
            requestAnimationFrame(() => el.classList.add('open'));
        });
    }

    function renderBulkBar() {
        const bar = document.getElementById('bulkActionBar');
        if (!state.bulkMode || !state.bulkScope || !state.bulkIds.size) {
            bar.classList.remove('visible', 'over-sheet');
            return;
        }
        const cnt = state.bulkIds.size;
        const isSheetScope = state.bulkScope === 'teacher-streams';
        bar.classList.toggle('over-sheet', isSheetScope);

        const trashSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;
        const xSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

        let actionBtns = '';
        if (state.bulkScope === 'streams') {
            actionBtns = `
                <button type="button" class="btn btn-primary btn-sm" data-action="open-bulk-sheet">${esc(tr('bulk_assign_btn'))}</button>
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-delete-streams" aria-label="${esc(tr('delete_btn'))}">${trashSvg}</button>`;
        } else if (state.bulkScope === 'teachers') {
            actionBtns = `
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-delete-teachers" aria-label="${esc(tr('delete_btn'))}">${trashSvg}</button>`;
        } else if (state.bulkScope === 'teacher-streams') {
            actionBtns = `
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-unassign-streams" aria-label="${esc(tr('unassign_btn'))}">${trashSvg}</button>`;
        }

        bar.innerHTML = `
            <div class="num t-sm fw-6 bulk-bar-label">
                ${esc(tr('bulk_selected_cnt'))}: <span class="c-accent">${cnt}</span>
            </div>
            <div class="bulk-bar-actions">
                ${actionBtns}
                <button type="button" class="bulk-icon-btn" data-action="cancel-bulk" aria-label="${esc(tr('cancel_btn'))}">${xSvg}</button>
            </div>`;
        bar.classList.add('visible');
    }

    // --------------------------------------------------------- Bottom Sheet & Telegram BackButton
    const backdropEl = document.getElementById('sheetBackdrop');
    const sheetEl = document.getElementById('bottomSheet');
    const sheetBody = document.getElementById('sheetBody');
    const a4ModalEl = document.getElementById('a4Modal');

    function captureAppScroll() {
        if (state.savedAppScroll === null) {
            const scroller = document.getElementById('appScroll');
            state.savedAppScroll = scroller ? scroller.scrollTop : 0;
        }
    }

    function restoreAppScrollIfIdle() {
        if (state.a4Open || state.sheetOpen || state.savedAppScroll === null) return;
        const targetScroll = state.savedAppScroll;
        state.savedAppScroll = null;
        const scroller = document.getElementById('appScroll');
        if (!scroller) return;
        if (scroller.scrollTop !== targetScroll) scroller.scrollTop = targetScroll;
        requestAnimationFrame(() => {
            if (!state.a4Open && !state.sheetOpen && scroller.scrollTop !== targetScroll) {
                scroller.scrollTop = targetScroll;
            }
        });
    }

    function syncBackBtn() {
        if (!tg?.BackButton) return;
        if (state.a4Open || state.sheetOpen || state.sheetStack.length > 0) tg.BackButton.show();
        else tg.BackButton.hide();
    }

    function closeTopOverlay() {
        if (state.a4Open) {
            closeA4Preview();
            return true;
        }
        if (state.sheetOpen) {
            closeSheet();
            return true;
        }
        return false;
    }

    tg?.BackButton?.onClick(() => {
        closeTopOverlay();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (state.a4Open || state.sheetOpen)) {
            e.preventDefault();
            closeTopOverlay();
        }
    });

    function openSheet(ctx, opts = {}) {
        tg?.disableVerticalSwipes?.();
        if (!state.sheetOpen && !state.a4Open) {
            captureAppScroll();
        }
        if (state.sheetOpen && state.sheetCtx && !opts.replace) {
            state.sheetStack.push({
                ctx: state.sheetCtx,
                scrollTop: sheetBody ? sheetBody.scrollTop : 0,
            });
        }
        state.sheetCtx = ctx;
        state.sheetOpen = true;
        if (sheetBody) sheetBody.scrollTop = 0;
        _doRenderSheet(ctx);
        if (sheetBody) sheetBody.scrollTop = 0;
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
        backdropEl.classList.add('open');
        sheetEl.classList.add('open');
        syncBackBtn();
    }

    function closeSheet(opts = {}) {
        if (state.bulkScope === 'teacher-streams') exitBulkMode(false);
        if (!opts.all && state.sheetStack.length > 0) {
            const prev = state.sheetStack.pop();
            state.sheetCtx = prev.ctx;
            state.sheetOpen = true;
            sheetEl.style.transition = '';
            sheetEl.style.transform = '';
            backdropEl.style.transition = '';
            backdropEl.style.opacity = '';
            _doRenderSheet(prev.ctx);
            if (sheetBody) sheetBody.scrollTop = prev.scrollTop || 0;
            backdropEl.classList.add('open');
            sheetEl.classList.add('open');
            syncBackBtn();
            return true;
        }
        state.sheetStack = [];
        state.sheetOpen = false;
        state.sheetCtx = null;
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
        backdropEl.classList.remove('open');
        sheetEl.classList.remove('open');
        syncBackBtn();
        restoreAppScrollIfIdle();
        return false;
    }

    async function refreshActiveSheet() {
        if (!state.sheetOpen || !state.sheetCtx) return;
        const ctx = state.sheetCtx;
        try {
            if (ctx.type === 'teacher' && ctx.teacher?.id) {
                const d = await api(`/api/tma/teacher/${ctx.teacher.id}`);
                if (state.sheetOpen && state.sheetCtx?.type === 'teacher' && state.sheetCtx.teacher?.id === ctx.teacher.id) {
                    state.sheetCtx = { ...state.sheetCtx, teacher: d.teacher, streams: d.streams };
                    renderSheet();
                }
            } else if (ctx.type === 'stream' && ctx.stream?.id) {
                const d = await api(`/api/tma/stream/${ctx.stream.id}/candidates`);
                if (state.sheetOpen && state.sheetCtx?.type === 'stream' && state.sheetCtx.stream?.id === ctx.stream.id) {
                    state.sheetCtx = {
                        ...state.sheetCtx,
                        stream: d.stream,
                        top: d.top,
                        all: d.all,
                        rows: d.stream.allocations.map((a) => ({ ...a })),
                    };
                    renderSheet();
                }
            }
        } catch (e) {
            // ignore transient refresh failure
        }
    }

    // Non-passive touch drag-to-dismiss optimized for 60/120fps on iOS WKWebView (zero reflows)
    (() => {
        const handle = document.getElementById('sheetHandle');
        let startY = 0, startTime = 0, dy = 0, active = false, bodyTracking = false;
        let cachedH = 400, cachedThreshold = 200, cachedFade = 300, rafId = 0, pendingY = 0;

        const renderDragFrame = () => {
            rafId = 0;
            if (!active) return;
            sheetEl.style.transform = `translate3d(0, ${pendingY}px, 0)`;
            backdropEl.style.opacity = String(Math.max(0, 1 - pendingY / cachedFade));
        };

        const applyDrag = (delta) => {
            dy = Math.max(0, delta);
            pendingY = dy;
            if (dy >= cachedThreshold) {
                if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                active = false;
                bodyTracking = false;
                haptic.tap('light');
                closeSheet({ all: true });
                return true;
            }
            if (!rafId) rafId = requestAnimationFrame(renderDragFrame);
            return false;
        };

        const beginDrag = (y) => {
            startY = y;
            startTime = Date.now();
            dy = 0;
            pendingY = 0;
            active = true;
            cachedH = sheetEl.offsetHeight || 400;
            cachedThreshold = Math.max(180, Math.round(cachedH * 0.48));
            cachedFade = Math.max(240, cachedH * 0.75);
            sheetEl.style.transition = 'none';
            backdropEl.style.transition = 'none';
        };

        const finishDrag = () => {
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            if (!active) {
                bodyTracking = false;
                return;
            }
            active = false;
            bodyTracking = false;
            const elapsed = Math.max(1, Date.now() - startTime);
            const velocity = dy / elapsed;
            sheetEl.style.transition = '';
            backdropEl.style.transition = '';
            if (dy > 75 || (dy > 32 && velocity > 0.45)) {
                closeSheet({ all: true });
            } else {
                sheetEl.style.transform = '';
                backdropEl.style.opacity = '';
            }
        };

        handle.addEventListener('touchstart', (e) => {
            bodyTracking = false;
            beginDrag(e.touches[0].clientY);
        }, { passive: false });

        handle.addEventListener('touchmove', (e) => {
            if (!active) return;
            e.preventDefault();
            e.stopPropagation();
            applyDrag(e.touches[0].clientY - startY);
        }, { passive: false });

        handle.addEventListener('touchend', finishDrag);
        handle.addEventListener('touchcancel', finishDrag);

        // Body swipe-to-dismiss: never interrupt normal scrolling or horizontal card swipes
        let canPullFromBody = false;
        let bodyStartX = 0;
        const PULL_THRESHOLD = 28;

        sheetBody.addEventListener('touchstart', (e) => {
            bodyStartX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            startTime = Date.now();
            dy = 0;
            const isInteractive = !!e.target.closest('button, [data-action], [data-swipeable="1"], input, a, textarea, .picker-item, .teacher-chip, .stepper, .chip');
            canPullFromBody = (sheetBody.scrollTop <= 1) && !isInteractive;
        }, { passive: true });

        sheetBody.addEventListener('touchmove', (e) => {
            const curX = e.touches[0].clientX;
            const curY = e.touches[0].clientY;
            if (!active) {
                if (!canPullFromBody) return;
                if (sheetBody.scrollTop > 1 || Math.abs(curX - bodyStartX) > 10) {
                    canPullFromBody = false;
                    return;
                }
                const delta = curY - startY;
                if (delta < -6) {
                    canPullFromBody = false;
                    return;
                }
                if (delta > PULL_THRESHOLD) {
                    e.preventDefault();
                    e.stopPropagation();
                    beginDrag(curY);
                }
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            applyDrag(curY - startY);
        }, { passive: false });

        sheetBody.addEventListener('touchend', () => {
            canPullFromBody = false;
            finishDrag();
        });
        sheetBody.addEventListener('touchcancel', () => {
            canPullFromBody = false;
            finishDrag();
        });

        backdropEl.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    })();

    // --------------------------------------------------------- In-App A4 Sheet Viewer
    function fitA4InModal() {
        if (!state.a4Open) return;
        const vp = document.getElementById('a4Viewport');
        const stage = document.getElementById('a4Stage');
        const paper = stage?.querySelector('.a4-paper');
        if (!vp || !stage || !paper) return;
        const avail = vp.clientWidth - 20;
        const base = Math.min(1, avail / state.a4RefWidth);
        const sc = base * (state.a4Zoom || 1);
        paper.style.transformOrigin = 'top left';
        paper.style.transform = `scale(${sc})`;
        stage.style.width = `${Math.round(state.a4RefWidth * sc)}px`;
        stage.style.height = `${Math.ceil(paper.offsetHeight * sc)}px`;
        stage.style.margin = '0 auto';
    }
    window.addEventListener('resize', fitA4InModal);

    // Pinch-to-zoom for the A4 sheet (passive listeners: native scroll is never blocked).
    (() => {
        const vp = document.getElementById('a4Viewport');
        if (!vp) return;
        let d0 = 0, z0 = 1, raf = 0;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        vp.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) { d0 = dist(e.touches); z0 = state.a4Zoom || 1; }
        }, { passive: true });
        vp.addEventListener('touchmove', (e) => {
            if (e.touches.length !== 2 || !d0) return;
            state.a4Zoom = Math.max(1, Math.min(4, z0 * dist(e.touches) / d0));
            if (!raf) raf = requestAnimationFrame(() => { raf = 0; fitA4InModal(); });
        }, { passive: true });
        vp.addEventListener('touchend', (e) => { if (e.touches.length < 2) d0 = 0; }, { passive: true });
        vp.addEventListener('dblclick', () => {
            state.a4Zoom = (state.a4Zoom || 1) > 1.05 ? 1 : 2;
            fitA4InModal();
        });
    })();

    async function openA4Preview(sheetApiUrl, pdfUrl, pdfName, titleText) {
        const d = await api(sheetApiUrl);
        if (!state.sheetOpen && !state.a4Open) captureAppScroll();
        state.a4Open = true;
        state.a4Zoom = 1;
        state.a4PdfUrl = pdfUrl;
        state.a4PdfName = pdfName;
        state.a4RefWidth = d.width || 820;
        const titleEl = document.getElementById('a4Title');
        if (titleEl) titleEl.textContent = titleText || (pdfName.includes('forma_3') ? 'Форма №3' : 'Форма №2');
        document.getElementById('a4Stage').innerHTML = d.html;
        a4ModalEl.classList.add('open');
        requestAnimationFrame(fitA4InModal);
        syncBackBtn();
    }

    function closeA4Preview() {
        state.a4Open = false;
        a4ModalEl.classList.remove('open');
        document.getElementById('a4Stage').innerHTML = '';
        syncBackBtn();
        restoreAppScrollIfIdle();
    }

    function reasonText(r) {
        if (r.code === 'profile') return tr('r_profile');
        if (r.code === 'senior_degree') return tr('r_senior');
        if (r.code === 'free') return `+${fmt(r.value)} ${tr('cr')}`;
        if (r.code === 'partial_free') return `+${fmt(r.value)} ${tr('cr')}`;
        if (r.code === 'overload') return `${tr('r_overload')} +${fmt(r.value)}`;
        if (r.code === 'sem_ok') return `${r.sem} ${tr('r_sem_ok')}`;
        if (r.code === 'sem_busy') return tr('r_sem_busy');
        return '';
    }

    function renderSheetCandidatesHtml(ctx) {
        const s = ctx.stream;
        const q = (ctx.q || '').toLowerCase().trim();
        const assignedIds = new Set((s?.allocations || []).map((a) => a.teacher_id));
        const replaceTarget = (s?.allocations || []).find((a) => a.teacher_id === ctx.replaceTid);
        const staffActionLabel = replaceTarget ? tr('replace_btn') : ((s?.allocations || []).length ? tr('add_to_stream') : tr('assign_1tap'));
        const vacActionLabel = replaceTarget ? tr('replace_btn') : ((s?.allocations || []).length ? tr('add_to_stream') : tr('assign_vac_btn'));

        const staffRest = (ctx.all || [])
            .filter((c) => !c.is_vacancy)
            .slice()
            .sort((a, b) => a.short_name.localeCompare(b.short_name, 'ru'))
            .filter((c) => !q || `${c.short_name} ${c.code} ${c.position}`.toLowerCase().includes(q));

        const vacRest = (ctx.all || [])
            .filter((c) => c.is_vacancy)
            .slice()
            .sort((a, b) => (Number(!!a.is_pool) - Number(!!b.is_pool)) || a.short_name.localeCompare(b.short_name, 'ru'))
            .filter((c) => !q || `${c.short_name} ${c.code} ${c.position}`.toLowerCase().includes(q));

        const staffHtml = staffRest.map((c) => {
            const inStream = assignedIds.has(c.teacher_id);
            return `
            <div class="cand-row" style="padding:8px 11px;">
                <div style="min-width:0;flex:1;">
                    <div class="t-md">${esc(c.short_name)} <span class="muted t-xs">(${fmt(c.year)}/${fmt(c.target)} ${esc(tr('cr'))})</span></div>
                </div>
                ${inStream
                    ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                    : `<button class="btn btn-ghost btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(staffActionLabel)}</button>`}
            </div>`;
        }).join('');

        const vacHtml = vacRest.length ? `
            <div class="t-xs fw-7 muted" style="margin:14px 0 7px;">${esc(tr('vac_section_title'))}</div>
            ${vacRest.map((c) => {
                const inStream = assignedIds.has(c.teacher_id);
                const badge = c.is_pool
                    ? `<span class="pill pill-mag">${esc(tr('pool_badge'))}</span>`
                    : `<span class="pill pill-vac">${esc(tr('vac_badge'))}</span>`;
                return `
                <div class="cand-row" style="padding:8px 11px;">
                    <div style="min-width:0;flex:1;">
                        <div class="t-md" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span>${esc(c.short_name)}</span>
                            ${badge}
                        </div>
                        <div class="t-xs muted num" style="margin-top:2px;">${esc(c.position)} · ${fmt(c.year)}/${fmt(c.target)} ${esc(tr('cr'))}</div>
                    </div>
                    ${inStream
                        ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                        : `<button class="btn btn-ghost btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(vacActionLabel)}</button>`}
                </div>`;
            }).join('')}` : '';

        return (staffHtml || `<div class="empty-state" style="padding:12px 0;">${esc(tr('nothing_found'))}</div>`) + vacHtml;
    }

    function _doRenderSheet(ctx) {
        if (!ctx) return;

        if (ctx.type === 'loading') {
            sheetBody.innerHTML = `
                <div class="sk-box sk-line" style="width:62%;height:22px;margin-bottom:8px;"></div>
                <div class="sk-box sk-line" style="width:44%;height:14px;margin-bottom:16px;"></div>
                <div class="sk-box sk-card" style="height:64px;"></div>
                <div class="sk-box sk-card" style="height:64px;"></div>
                <div class="sk-box sk-card" style="height:64px;"></div>`;
            return;
        }

        if (ctx.type === 'stream') {
            const s = ctx.stream;
            const backSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
            const editSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="M15 5l4 4"/></svg>`;
            const headHtml = `
                <div class="row-start" style="margin-bottom:3px;align-items:center;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                        <button type="button" class="sec-icon-btn neutral" data-action="close-sheet" aria-label="Назад" title="Назад">${backSvg}</button>
                        <div class="t-lg" style="min-width:0;">${esc(s.discipline)}</div>
                    </div>
                    <button type="button" class="sec-icon-btn profile-edit-btn" data-action="edit-current-stream" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>
                </div>
                <div class="t-sm muted num" style="margin-bottom:12px;">
                    ${esc(s.groups)} · <strong>${fmt(s.credits)} ${esc(tr('cr'))} (${s.hours} ${esc(tr('hr'))})</strong> · ${s.semester} ${esc(tr('sem'))}
                </div>`;

            if (ctx.mode === 'split') {
                const used = ctx.rows.reduce((a, r) => a + Number(r.credits || 0), 0);
                const over = used > s.credits + 0.01;
                const pct = Math.min(100, Math.round((used / s.credits) * 100));
                const takenIds = new Set(ctx.rows.map((r) => Number(r.teacher_id)));
                const availStaff = state.teachers.filter((t) => !t.is_vacancy && !takenIds.has(t.id));
                const availVac = state.teachers.filter((t) => t.is_vacancy && !takenIds.has(t.id));

                sheetBody.innerHTML = headHtml + `
                    <div class="segmented">
                        <button data-action="sheet-mode" data-mode="quick">${esc(tr('mode_quick'))}</button>
                        <button class="active" data-action="sheet-mode" data-mode="split">${esc(tr('mode_split'))}</button>
                    </div>
                    <div class="row-between t-sm fw-6 num">
                        <span>${esc(tr('split_bar'))}</span>
                        <span class="${over ? 'c-err' : 'c-ok'}">${fmt(used)} ${esc(tr('split_of'))} ${fmt(s.credits)} ${esc(tr('cr'))}</span>
                    </div>
                    <div class="meter" style="margin-bottom:10px;"><span style="width:${pct}%;background:${over ? 'var(--err)' : 'var(--accent)'};"></span></div>
                    <div style="display:flex;gap:6px;margin-bottom:10px;">
                        <button class="chip" data-action="split-preset" data-parts="2">${esc(tr('split_preset_2'))}</button>
                        <button class="chip" data-action="split-preset" data-parts="3">${esc(tr('split_preset_3'))}</button>
                        <button class="chip" data-action="split-fill">${esc(tr('split_fill'))}</button>
                    </div>
                    ${ctx.rows.map((r, i) => `
                        <div class="split-row">
                            <div style="min-width:0;flex:1;">
                                <div class="t-md" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.short_name)}</div>
                                <div class="t-xs muted num">${Math.round(r.credits * 30)} ${esc(tr('hr'))}</div>
                            </div>
                            <div class="stepper num">
                                <button data-action="split-step" data-idx="${i}" data-delta="-0.5">−</button>
                                <input type="number" step="0.5" min="0.5" max="${s.credits}" value="${r.credits}" data-action="split-input" data-idx="${i}">
                                <button data-action="split-step" data-idx="${i}" data-delta="0.5">+</button>
                            </div>
                            <button class="btn btn-danger btn-xs" data-action="split-rm" data-idx="${i}">✕</button>
                        </div>`).join('')}
                    ${availStaff.length ? `
                        <div class="form-lbl" style="margin-top:8px;">${esc(tr('split_add'))}</div>
                        <div class="picker-list" style="margin-bottom:10px;">
                            ${availStaff.map((t) => `
                                <button type="button" class="picker-item" data-action="split-add-btn" data-tid="${t.id}">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="t-xs muted num">${fmt(t.year)}/${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </button>`).join('')}
                        </div>` : ''}
                    ${availVac.length ? `
                        <div class="form-lbl" style="margin-top:6px;">${esc(tr('vac_section_title'))}</div>
                        <div class="picker-list" style="margin-bottom:12px;">
                            ${availVac.map((t) => `
                                <button type="button" class="picker-item" data-action="split-add-btn" data-tid="${t.id}">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="t-xs muted num">${fmt(t.year)}/${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </button>`).join('')}
                        </div>` : ''}
                    <button class="btn btn-primary btn-block" ${over ? 'disabled style="opacity:0.45;"' : ''} data-action="split-save">
                        ${esc(tr('split_save'))}
                    </button>`;
                return;
            }

            const assignedIds = new Set(s.allocations.map((a) => a.teacher_id));
            const replaceTarget = s.allocations.find((a) => a.teacher_id === ctx.replaceTid);
            const actionLabel = replaceTarget ? tr('replace_btn') : (s.allocations.length ? tr('add_to_stream') : tr('assign_1tap'));

            const allocBar = s.allocations.length ? `
                <div id="sheetAllocBar" class="card" style="background:var(--bg);padding:10px 12px;margin-bottom:12px;">
                    <div class="row-between" style="margin-bottom:6px;">
                        <span class="t-xs fw-7 muted" style="text-transform:uppercase;">${esc(tr('current_alloc'))} (${s.allocations.length})</span>
                        <button class="link-btn c-err t-xs" data-action="clear-stream">${esc(tr('clear_all'))}</button>
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                        ${s.allocations.map((a) => `
                            <span class="teacher-chip ${ctx.replaceTid === a.teacher_id ? 'vacancy' : ''}" data-action="pick-replace-target" data-tid="${a.teacher_id}" style="cursor:pointer;">
                                ${esc(a.short_name)} · ${fmt(a.credits)} ${esc(tr('cr'))}
                                <strong data-action="remove-one-share" data-tid="${a.teacher_id}" class="c-err chip-del-hit">✕</strong>
                            </span>`).join('')}
                    </div>
                    ${replaceTarget ? `<div class="t-xs muted" style="margin-top:6px;">${esc(tr('replace_who'))} <strong>${esc(replaceTarget.short_name)}</strong></div>` : ''}
                </div>` : '';

            const topHtml = (ctx.top || []).filter((c) => !c.is_vacancy).map((c) => {
                const cls = c.score >= 75 ? '' : (c.score >= 50 ? 'mid' : 'low');
                const inStream = assignedIds.has(c.teacher_id);
                return `
                <div class="cand-row">
                    <div class="score-ring ${cls} num">${c.score}%</div>
                    <div style="flex:1;min-width:0;">
                        <div class="t-md">${esc(c.short_name)}</div>
                        <div class="t-xs muted num">${c.reasons.map(reasonText).filter(Boolean).join(' · ')}</div>
                    </div>
                    ${inStream
                        ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                        : `<button class="btn btn-primary btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(actionLabel)}</button>`}
                </div>`;
            }).join('');

            sheetBody.innerHTML = headHtml + `
                <div class="segmented">
                    <button class="active" data-action="sheet-mode" data-mode="quick">${esc(tr('mode_quick'))}</button>
                    <button data-action="sheet-mode" data-mode="split">${esc(tr('mode_split'))}</button>
                </div>
                ${allocBar}
                ${topHtml ? `<div class="t-xs fw-7 muted" style="margin-bottom:7px;">${esc(tr('top3_title'))}</div>${topHtml}` : ''}
                <div class="t-xs fw-7 muted" style="margin:12px 0 7px;">${esc(tr('all_teachers'))}</div>
                <input class="field-input" style="margin-bottom:8px;" placeholder="${esc(tr('search_teachers'))}" value="${esc(ctx.q || '')}" data-action="sheet-search">
                <div id="sheetAllTeachersList">
                    ${renderSheetCandidatesHtml(ctx)}
                </div>`;
            return;
        }

        if (ctx.type === 'teacher') {
            const t = ctx.teacher;
            const canEdit = state.perms.has('assign');
            const inPopupBulk = canEdit && state.bulkMode && state.bulkScope === 'teacher-streams';
            const editSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="M15 5l4 4"/></svg>`;
            const unassignSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
            sheetBody.innerHTML = `
                <div class="row-start">
                    <div>
                        <div class="t-lg">${esc(t.full_name)}</div>
                        <div class="t-sm muted" style="margin:2px 0 10px;">${esc(t.position)} · ${esc(t.degree)} · ${t.rate} ${esc(tr('rate_short'))}</div>
                    </div>
                    ${canEdit ? `<button type="button" class="sec-icon-btn profile-edit-btn" data-action="edit-teacher" data-id="${t.id}" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>` : ''}
                </div>
                ${canEdit && t.is_vacancy && !t.is_pool ? `
                    <button class="btn btn-ok btn-block" style="margin-bottom:10px;" data-action="hire-vacancy" data-id="${t.id}">
                        ${esc(tr('hire_on_vac_btn'))}
                    </button>` : ''}
                <div class="kpi-grid num">
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.sem1)}</div><div class="kpi-lbl">I ${esc(tr('sem'))}</div></div>
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.sem2)}</div><div class="kpi-lbl">II ${esc(tr('sem'))}</div></div>
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.year)}/${fmt(t.target)}</div><div class="kpi-lbl">${t.percent}%</div></div>
                </div>
                <button class="btn btn-ghost btn-block" style="margin-bottom:12px;" data-action="preview-form2" data-id="${t.id}">
                    ${esc(tr('open_f2_a4'))}
                </button>
                ${inPopupBulk ? (() => {
                    const allPopSel = ctx.streams.length > 0 && ctx.streams.every((s) => state.bulkIds.has(s.id));
                    return `<div class="section-bar bulk-bar-top" style="margin-bottom:8px;">
                        <button type="button" class="select-all-btn ${allPopSel ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allPopSel ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                            <span class="select-all-box">${allPopSel ? '✓' : ''}</span>
                            <span class="num t-xs muted"><strong class="c-accent">${state.bulkIds.size}</strong> / ${ctx.streams.length}</span>
                        </button>
                    </div>`;
                })() : ''}
                <div style="${inPopupBulk ? 'padding-bottom:68px;' : ''}">
                ${ctx.streams.map((s) => {
                    const sel = inPopupBulk && state.bulkIds.has(s.id);
                    return `
                    <article class="swipe-card sheet-swipe-card ${sel ? 'selected' : ''}" data-sid="${s.id}">
                        ${canEdit ? `
                        <button type="button" class="swipe-del-btn" data-action="swipe-unassign-stream" data-id="${s.id}" data-tid="${t.id}">
                            ${unassignSvg}
                            <span>${esc(tr('unassign_btn'))}</span>
                        </button>` : ''}
                        <div class="teacher-stream-cell" ${canEdit ? `data-swipeable="1" data-selectable="1" data-scope="teacher-streams" data-action="jump-stream" data-id="${s.id}" data-tid="${t.id}" style="cursor:pointer;"` : ''}>
                            ${inPopupBulk ? `<div class="bulk-check">${sel ? '✓' : ''}</div>` : ''}
                            <div style="min-width:0;flex:1;">
                                <div class="t-md">${esc(s.discipline)}</div>
                                <div class="t-xs muted">${esc(s.groups)} · ${s.semester} ${esc(tr('sem'))}</div>
                            </div>
                            <span class="pill pill-lec num">${fmt(s.my_credits)} ${esc(tr('cr'))}</span>
                        </div>
                    </article>`;
                }).join('')}
                </div>`;
            return;
        }

        if (ctx.type === 'teacher-form') {
            const f = ctx.form;
            const isSelf = Boolean(ctx.isSelf || state.user?.teacher_id === f.id || (state.user?.id && f.user_id && state.user.id === f.user_id));
            const norm = state.department.norm_credits || 65;
            const positions = ['Профессор', 'Доцент', 'Старший преподаватель', 'Преподаватель', 'Ассистент', 'Заведующий кафедрой'];
            const degrees = ['Магистр', 'PhD', 'к.т.н.', 'д.т.н.', 'Без степени'];
            const activePos = positions.find((p) => (f.position_ru || '').includes(p)) || positions[3];
            const activeDeg = degrees.find((d) => (f.degree_ru || '').includes(d)) || degrees[0];
            const title = isSelf ? tr('my_profile_edit_title') : (ctx.hire ? tr('t_form_hire') : (f.id ? tr('t_form_edit') : tr('t_form_new')));
            const headerHint = isSelf ? `<div class="t-xs muted" style="margin-bottom:12px;">${esc(tr('my_profile_hint'))}</div>` : '';

            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:${isSelf ? '4px' : '10px'};">
                    ${esc(title)}
                </div>
                ${headerHint}
                ${!ctx.hire && !isSelf ? `
                <div class="segmented">
                    <button type="button" class="${!f.is_vacancy ? 'active' : ''}" data-action="tf-vac-toggle" data-vac="0">${esc(tr('t_type_staff'))}</button>
                    <button type="button" class="${f.is_vacancy ? 'active' : ''}" data-action="tf-vac-toggle" data-vac="1">${esc(tr('t_type_vac'))}</button>
                </div>` : ''}
                <div class="form-group">
                    <label class="form-lbl">${esc(f.is_vacancy ? tr('lbl_vac_name') : tr('lbl_fio'))}</label>
                    <input id="tfFullName" class="field-input" value="${esc(f.full_name)}" placeholder="${esc(f.is_vacancy ? tr('ph_vac_name') : tr('ph_fio'))}">
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_pos'))}</label>
                    <div class="choice-pills">
                        ${positions.map((p) => `
                            <button type="button" class="choice-pill ${activePos === p ? 'active' : ''}" data-action="tf-pick" data-field="position_ru" data-val="${esc(p)}">${esc(p)}</button>`).join('')}
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_deg'))}</label>
                    <div class="choice-pills">
                        ${degrees.map((d) => `
                            <button type="button" class="choice-pill ${activeDeg === d ? 'active' : ''}" data-action="tf-pick" data-field="degree_ru" data-val="${esc(d)}">${esc(d)}</button>`).join('')}
                    </div>
                </div>
                ${isSelf ? `
                <div class="card" style="background:var(--bg);margin-bottom:12px;padding:10px 12px;">
                    <div class="row-between t-sm">
                        <span class="muted">${esc(tr('lbl_rate'))} / ${esc(tr('my_norm'))}</span>
                        <strong class="num">${f.rate} ${esc(tr('rate_short'))} · ${f.target} ${esc(tr('cr'))}</strong>
                    </div>
                    <div class="t-xs muted" style="margin-top:3px;">${esc(tr('rate_fixed_hint'))}</div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_comp'))}</label>
                    <textarea id="tfComp" class="field-input" rows="3" placeholder="${esc(tr('ph_comp'))}" style="resize:vertical;">${esc(f.competencies || '')}</textarea>
                </div>
                ` : `
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_rate'))}</label>
                    <div class="choice-pills num">
                        ${[0.25, 0.5, 0.75, 1.0, 1.25, 1.5].map((r) => `
                            <button type="button" class="choice-pill ${Number(f.rate) === r ? 'active' : ''}" data-action="tf-pick" data-field="rate" data-val="${r}" data-norm="${norm}">${r}</button>`).join('')}
                    </div>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_target'))}</label>
                        <input id="tfTarget" type="number" step="0.5" class="field-input num" value="${f.target}">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_comp'))}</label>
                        <input id="tfComp" class="field-input" value="${esc(f.competencies)}" placeholder="${esc(tr('ph_comp'))}">
                    </div>
                </div>
                ${!f.is_vacancy ? `
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_role'))}</label>
                    <div class="segmented compact">
                        ${['teacher', 'viewer', 'admin'].map((r) => `
                            <button type="button" class="${(f.role || 'teacher') === r ? 'active' : ''}" data-action="tf-pick" data-field="role" data-val="${r}">${esc(roleName(r))}</button>`).join('')}
                    </div>
                </div>` : ''}
                `}
                <button class="btn btn-primary btn-block" data-action="save-teacher-form">${esc(tr('save_btn'))}</button>
                ${f.id && !ctx.hire && !isSelf ? `
                    <button class="btn btn-danger btn-block" style="margin-top:8px;" data-action="del-teacher" data-id="${f.id}" data-armed="${ctx.confirmDel ? '1' : '0'}">
                        ${esc(ctx.confirmDel ? tr('confirm_del_btn') : tr('delete_btn'))}
                    </button>` : ''}
                ${isSelf ? `
                    <button type="button" class="btn btn-ghost btn-block" style="margin-top:8px;color:var(--err);" data-action="logout-me">
                        ${esc(tr('logout_btn'))}
                    </button>` : ''}`;
            return;
        }

        if (ctx.type === 'stream-form') {
            const f = ctx.form;
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:10px;">${esc(f.id ? tr('s_form_edit') : tr('s_form_new'))}</div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_disc_ru'))}</label>
                    <input id="sfDiscRu" class="field-input" value="${esc(f.discipline_ru)}" placeholder="Компьютерные сети">
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_disc_kk'))}</label>
                    <input id="sfDiscKk" class="field-input" value="${esc(f.discipline_kk)}" placeholder="Компьютерлік желілер">
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_groups'))}</label>
                        <input id="sfGroups" class="field-input" value="${esc(f.groups)}" placeholder="ВТ-21, ИС-21">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_students'))}</label>
                        <input id="sfStudents" type="number" class="field-input num" value="${f.students}">
                    </div>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_credits'))}</label>
                        <input id="sfCredits" type="number" step="0.5" min="0.5" class="field-input num" value="${f.credits}">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_sem'))}</label>
                        <div class="segmented compact">
                            <button type="button" class="${Number(f.semester) === 1 ? 'active' : ''}" data-action="sf-pick" data-field="semester" data-val="1">1 ${esc(tr('sem'))}</button>
                            <button type="button" class="${Number(f.semester) === 2 ? 'active' : ''}" data-action="sf-pick" data-field="semester" data-val="2">2 ${esc(tr('sem'))}</button>
                        </div>
                    </div>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_kind'))}</label>
                        <div class="segmented compact">
                            <button type="button" class="${f.with_lecture ? 'active' : ''}" data-action="sf-pick" data-field="with_lecture" data-val="1">${esc(tr('lec_badge'))}</button>
                            <button type="button" class="${!f.with_lecture ? 'active' : ''}" data-action="sf-pick" data-field="with_lecture" data-val="0">${esc(tr('lab_badge'))}</button>
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_level'))}</label>
                        <div class="segmented compact">
                            <button type="button" class="${Number(f.level) === 0 ? 'active' : ''}" data-action="sf-pick" data-field="level" data-val="0">${esc(tr('lvl_bach'))}</button>
                            <button type="button" class="${Number(f.level) >= 1 ? 'active' : ''}" data-action="sf-pick" data-field="level" data-val="1">${esc(tr('lvl_mag'))}</button>
                        </div>
                    </div>
                </div>
                <button class="btn btn-primary btn-block" data-action="save-stream-form">${esc(tr('save_btn'))}</button>
                ${f.id ? `
                    <button class="btn btn-danger btn-block" style="margin-top:8px;" data-action="del-stream" data-id="${f.id}" data-armed="${ctx.confirmDel ? '1' : '0'}">
                        ${esc(ctx.confirmDel ? tr('confirm_del_btn') : tr('delete_btn'))}
                    </button>` : ''}`;
            return;
        }

        if (ctx.type === 'role-picker') {
            const u = ctx.user;
            const cleanName = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
            const roles = ['teacher', 'viewer', 'admin'];
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:4px;">${esc(cleanName)}</div>
                <div class="t-xs muted" style="margin-bottom:12px;">${esc(tr('lbl_role'))}</div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${roles.map((r) => `
                        <button type="button" class="btn ${u.role === r ? 'btn-primary' : 'btn-ghost'} btn-block" style="justify-content:space-between;" data-action="set-user-role" data-uid="${u.id}" data-role="${r}">
                            <span>${esc(roleName(r, true))}</span>
                            ${u.role === r ? '<span>✓</span>' : ''}
                        </button>`).join('')}
                </div>`;
            return;
        }

        if (ctx.type === 'user-form') {
            const uf = ctx.form || (ctx.form = { full_name: '', role: 'viewer', teacher_id: null });
            const staffList = (state.teachers || []).filter((t) => !t.is_vacancy);
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:10px;">${esc(tr('u_form_new'))}</div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_fio'))}</label>
                    <input id="ufName" class="field-input" value="${esc(uf.full_name)}" placeholder="${esc(tr('ph_fio'))}">
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_role'))}</label>
                    <div class="segmented compact">
                        ${['viewer', 'teacher', 'admin'].map((r) => `
                            <button type="button" class="${uf.role === r ? 'active' : ''}" data-action="uf-pick-role" data-val="${r}">${esc(roleName(r))}</button>`).join('')}
                    </div>
                </div>
                ${uf.role === 'teacher' ? `
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_link_teacher'))}</label>
                    <div class="picker-list">
                        <button type="button" class="picker-item ${!uf.teacher_id ? 'active' : ''}" data-action="uf-pick-teacher" data-tid="">
                            <span>${esc(tr('link_teacher_auto'))}</span>
                            ${!uf.teacher_id ? '<span>✓</span>' : ''}
                        </button>
                        ${staffList.map((t) => `
                            <button type="button" class="picker-item ${uf.teacher_id === t.id ? 'active' : ''}" data-action="uf-pick-teacher" data-tid="${t.id}">
                                <span>${esc(t.full_name)}</span>
                                ${uf.teacher_id === t.id ? '<span>✓</span>' : ''}
                            </button>`).join('')}
                    </div>
                </div>` : ''}
                <button class="btn btn-primary btn-block" data-action="save-user-form">${esc(tr('save_btn'))}</button>`;
            return;
        }

        if (ctx.type === 'dept-form') {
            const d = state.department;
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:10px;">${esc(tr('dept_title'))}</div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_dept_ru'))}</label>
                    <input id="dfNameRu" class="field-input" value="${esc(d.name_ru)}">
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_dept_kk'))}</label>
                    <input id="dfNameKk" class="field-input" value="${esc(d.name_kk)}">
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_acad_year'))}</label>
                        <input id="dfYear" class="field-input num" value="${esc(d.academic_year)}">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_base_norm'))}</label>
                        <input id="dfNorm" type="number" step="1" class="field-input num" value="${d.norm_credits}">
                    </div>
                </div>
                <button class="btn btn-primary btn-block" data-action="save-dept-form">${esc(tr('save_btn'))}</button>`;
            return;
        }

        if (ctx.type === 'user-profile-form') {
            const fn = ctx.full_name || '';
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:10px;">${esc(tr('my_profile_edit_title'))}</div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_fio'))}</label>
                    <input id="upFullName" class="field-input" value="${esc(fn)}" placeholder="${esc(tr('ph_fio'))}">
                </div>
                <button class="btn btn-primary btn-block" data-action="save-user-profile">${esc(tr('save_btn'))}</button>`;
            return;
        }

        if (ctx.type === 'import-sheet') {
            state.importReplace = false;
            const tplUrl = `/api/tma/export/template-csv?dl_token=${encodeURIComponent(state.dlToken)}`;
            const docSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`;
            const uploadCloudSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`;
            const downloadSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;

            sheetBody.innerHTML = `
                <div class="import-sheet-wrap">
                    <div class="import-head">
                        <div class="import-head-icon">${docSvg}</div>
                        <div>
                            <div class="t-lg fw-7">${esc(tr('import_title'))}</div>
                            <div class="t-xs muted" style="margin-top:2px;">${esc(tr('import_desc'))}</div>
                        </div>
                    </div>

                    <div class="segmented import-mode-seg" role="group">
                        <button type="button" class="active" data-action="set-import-mode" data-mode="append">
                            ${esc(tr('import_mode_append'))}
                        </button>
                        <button type="button" class="" data-action="set-import-mode" data-mode="replace">
                            ${esc(tr('import_mode_replace'))}
                        </button>
                    </div>
                    <div id="importModeHint" class="import-mode-hint">${esc(tr('import_mode_append_desc'))}</div>

                    <input type="file" id="importFileInput" accept=".xlsx,.xls,.csv,.tsv" style="display:none;">
                    <button type="button" class="import-dropzone" data-action="trigger-import-file">
                        <div class="import-dropzone-icon">${uploadCloudSvg}</div>
                        <div class="import-dropzone-title">${esc(tr('import_drop_title'))}</div>
                        <div class="import-dropzone-sub">${esc(tr('import_drop_sub'))}</div>
                    </button>

                    <button type="button" class="import-tpl-btn" data-action="ext-download" data-url="${esc(tplUrl)}" data-fn="uniload_import_template.csv">
                        ${downloadSvg}
                        <span>${esc(tr('import_template_action'))}</span>
                    </button>

                    <details class="import-details">
                        <summary class="import-details-sum">${esc(tr('import_paste_toggle'))}</summary>
                        <div class="import-details-body">
                            <textarea id="importPasteText" rows="3" class="field-input" placeholder="${esc(tr('import_paste_ph'))}"></textarea>
                            <button type="button" class="btn btn-ghost btn-block btn-sm" style="margin-top:8px;" data-action="submit-import-paste">
                                ${esc(tr('import_run_btn'))}
                            </button>
                        </div>
                    </details>

                    <div class="import-dev-footer">
                        <span class="muted t-xs">${esc(tr('import_dev_tools'))}</span>
                        <div class="import-dev-actions">
                            <button type="button" class="link-btn t-xs" data-action="reset-workspace" data-mode="demo">${esc(tr('reset_demo_btn'))}</button>
                            <span class="muted" style="opacity:0.4;">•</span>
                            <button type="button" class="link-btn t-xs" style="color:var(--err);" data-action="reset-workspace" data-mode="empty">${esc(tr('reset_empty_btn'))}</button>
                        </div>
                    </div>
                </div>`;
            return;
        }

        if (ctx.type === 'bulk') {
            const selected = state.streams.filter((s) => state.bulkIds.has(s.id));
            const sumCr = selected.reduce((a, s) => a + s.credits, 0);
            const staffSorted = state.teachers.filter((t) => !t.is_vacancy).sort((a, b) => b.free - a.free);
            const vacSorted = state.teachers.filter((t) => t.is_vacancy).sort((a, b) => (Number(!!a.is_pool) - Number(!!b.is_pool)) || (b.free - a.free));
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:4px;">${esc(tr('bulk_assign_btn'))} (${selected.length})</div>
                <div class="t-sm muted num" style="margin-bottom:12px;">Σ <strong>${fmt(sumCr)} ${esc(tr('cr'))}</strong> (${Math.round(sumCr * 30)} ${esc(tr('hr'))})</div>
                <div class="t-xs fw-7 muted" style="margin-bottom:7px;">${esc(tr('all_teachers'))}</div>
                ${staffSorted.map((t) => `
                    <div class="cand-row">
                        <div>
                            <div class="t-md">${esc(t.short_name)}</div>
                            <div class="t-xs muted num">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('free_rem'))})</div>
                        </div>
                        <button class="btn btn-primary btn-sm" data-action="exec-bulk" data-tid="${t.id}">${esc(tr('assign_1tap'))}</button>
                    </div>`).join('')}
                ${vacSorted.length ? `
                    <div class="t-xs fw-7 muted" style="margin:14px 0 7px;">${esc(tr('vac_section_title'))}</div>
                    ${vacSorted.map((t) => `
                        <div class="cand-row">
                            <div>
                                <div class="t-md" style="display:flex;align-items:center;gap:6px;">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="pill ${t.is_pool ? 'pill-mag' : 'pill-vac'}">${esc(t.is_pool ? tr('pool_badge') : tr('vac_badge'))}</span>
                                </div>
                                <div class="t-xs muted num">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('free_rem'))})</div>
                            </div>
                            <button class="btn btn-ghost btn-sm" data-action="exec-bulk" data-tid="${t.id}">${esc(tr('assign_vac_btn'))}</button>
                        </div>`).join('')}` : ''}`;
            return;
        }

        if (ctx.type === 'stream-filters') {
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:14px;">${esc(tr('filters_title'))}</div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('filter_sem_lbl'))}</label>
                    <div class="segmented" style="margin-bottom:4px;">
                        <button type="button" class="${state.streamSem === '' ? 'active' : ''}" data-action="set-stream-sem" data-val="">${esc(tr('f_all'))}</button>
                        <button type="button" class="${state.streamSem === '1' ? 'active' : ''}" data-action="set-stream-sem" data-val="1">${esc(tr('f_sem1_full'))}</button>
                        <button type="button" class="${state.streamSem === '2' ? 'active' : ''}" data-action="set-stream-sem" data-val="2">${esc(tr('f_sem2_full'))}</button>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('filter_comp_lbl'))}</label>
                    <div class="segmented" style="margin-bottom:4px;">
                        <button type="button" class="${!state.streamSplit ? 'active' : ''}" data-action="set-stream-split" data-val="0">${esc(tr('filter_any'))}</button>
                        <button type="button" class="${state.streamSplit ? 'active' : ''}" data-action="set-stream-split" data-val="1">${esc(tr('filter_split_only'))}</button>
                    </div>
                </div>
                <div style="display:flex;gap:8px;margin-top:14px;">
                    <button type="button" class="btn btn-ghost" style="flex:1;" data-action="clear-stream-filters">${esc(tr('filter_reset'))}</button>
                    <button type="button" class="btn btn-primary" style="flex:1;" data-action="close-sheet">${esc(tr('filter_done'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'note') {
            sheetBody.innerHTML = `
                <div class="t-lg" style="margin-bottom:10px;">${esc(tr('my_note_btn'))}</div>
                <textarea id="teacherNoteText" rows="4" class="field-input" placeholder="${esc(tr('my_note_ph'))}" style="margin-bottom:10px;"></textarea>
                <button class="btn btn-primary btn-block" data-action="submit-note">${esc(tr('my_send'))}</button>`;
        }
    }

    function renderSheet() {
        const ctx = state.sheetCtx;
        if (!ctx) return;
        const prevScroll = sheetBody ? sheetBody.scrollTop : 0;
        const allocBefore = sheetBody?.querySelector('#sheetAllocBar');
        const hBefore = allocBefore ? allocBefore.offsetHeight : 0;

        _doRenderSheet(ctx);

        if (sheetBody) {
            if (prevScroll > 5) {
                const allocAfter = sheetBody.querySelector('#sheetAllocBar');
                const hAfter = allocAfter ? allocAfter.offsetHeight : 0;
                const delta = hAfter - hBefore;
                sheetBody.scrollTop = Math.max(0, prevScroll + delta);
            } else {
                sheetBody.scrollTop = 0;
            }
        }
    }

    function showToast(msg, undoSnap = null) {
        state.lastUndo = undoSnap;
        const el = document.getElementById('toastPill');
        el.innerHTML = `<span>${esc(msg)}</span>${undoSnap ? `<button class="toast-undo" data-action="undo">${esc(tr('undo'))}</button>` : ''}`;
        el.classList.add('show');
        clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => el.classList.remove('show'), undoSnap ? 6000 : 2500);
    }

    async function loadInbox() {
        const d = await api('/api/tma/inbox');
        state.inboxItems = d.items || [];
        renderMain();
    }

    async function loadUsers() {
        const d = await api('/api/tma/users');
        state.usersList = d.users || [];
        renderMain();
    }

    function downloadExternal(url, filename) {
        const abs = new URL(url, location.origin).href;
        if (tg?.downloadFile && INIT_DATA) {
            try { tg.downloadFile({ url: abs, file_name: filename }); return; } catch (_) {}
        }
        if (tg?.openLink && INIT_DATA) tg.openLink(abs);
        else {
            const a = document.createElement('a');
            a.href = abs;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
    }

    document.addEventListener('click', async (e) => {
        const langBtn = e.target.closest('[data-lang]');
        if (langBtn) {
            const targetLang = langBtn.dataset.lang;
            if (targetLang === state.lang) return;
            haptic.select();
            document.querySelectorAll('.seg-lang').forEach((seg) => {
                seg.setAttribute('data-active', targetLang);
                seg.querySelectorAll('button').forEach((b) => {
                    b.classList.toggle('active', b.dataset.lang === targetLang);
                });
            });
            state.lang = targetLang;
            try { localStorage.setItem('uniload_lang', targetLang); } catch (_) {}
            setTimeout(async () => {
                try {
                    const d = await api('/api/tma/lang', { method: 'POST', body: { lang: targetLang } });
                    state.inboxItems = null;
                    applyBootstrap(d);
                } catch (_) {
                    renderAll();
                }
            }, 180);
            return;
        }

        if (e.target === backdropEl) { closeSheet({ all: true }); return; }

        if (e.target.closest('#identityPill') && state.devCanSwitch) {
            haptic.tap();
            const d = await api('/api/tma/dev-login', { method: 'POST', body: { user_id: 0 } });
            applyBootstrap(d);
            return;
        }

        const actEl = e.target.closest('[data-action]');
        if (!actEl) return;
        const act = actEl.dataset.action;

        try {
            if (act === 'switch-tab') {
                haptic.select();
                exitBulkMode(false);
                state.tab = actEl.dataset.tab;
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'stream-status') {
                haptic.select();
                state.streamStatus = actEl.dataset.val;
                renderAll();
            } else if (act === 'open-filter-sheet') {
                haptic.tap();
                openSheet({ type: 'stream-filters' });
            } else if (act === 'set-stream-sem') {
                haptic.select();
                state.streamSem = actEl.dataset.val;
                renderAll();
                renderSheet();
            } else if (act === 'set-stream-split') {
                haptic.select();
                state.streamSplit = actEl.dataset.val === '1';
                renderAll();
                renderSheet();
            } else if (act === 'clear-stream-filters') {
                haptic.select();
                state.streamSem = '';
                state.streamSplit = false;
                renderAll();
                if (state.sheetOpen && state.sheetCtx?.type === 'stream-filters') renderSheet();
            } else if (act === 'close-sheet') {
                haptic.tap();
                closeSheet();
            } else if (act === 'stream-filter') {
                haptic.select();
                state.streamStatus = actEl.dataset.val;
                renderAll();
            } else if (act === 'teacher-filter') {
                haptic.select();
                state.teacherFilter = actEl.dataset.val;
                renderAll();
            } else if (act === 'toggle-bulk' || act === 'cancel-bulk') {
                haptic.tap();
                exitBulkMode();
            } else if (act === 'bulk-select-visible') {
                haptic.select();
                let visIds = [];
                if (state.bulkScope === 'teachers') {
                    visIds = filteredTeachers().map((t) => t.id);
                } else if (state.bulkScope === 'teacher-streams' && state.sheetCtx?.type === 'teacher') {
                    visIds = (state.sheetCtx.streams || []).map((s) => s.id);
                } else {
                    visIds = filteredStreams().map((s) => s.id);
                }
                const allSel = visIds.length > 0 && visIds.every((id) => state.bulkIds.has(id));
                visIds.forEach((id) => { if (allSel) state.bulkIds.delete(id); else state.bulkIds.add(id); });
                if (!state.bulkIds.size) {
                    exitBulkMode();
                } else if (state.bulkScope === 'teacher-streams') {
                    renderSheet();
                    renderBulkBar();
                } else {
                    renderAll();
                }
            } else if (act === 'swipe-del-stream') {
                haptic.tap('medium');
                const d = await api(`/api/tma/streams/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-delete-streams') {
                const ids = [...state.bulkIds];
                if (!ids.length) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Таңдалған ${ids.length} ағынды өшіруге сенімдісіз бе?`
                        : `Вы уверены, что хотите удалить выбранные потоки (${ids.length})?`,
                    `${tr('delete_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api('/api/tma/streams/bulk-delete', { method: 'POST', body: { item_ids: ids } });
                haptic.ok();
                exitBulkMode(false);
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-delete-teachers') {
                const ids = [...state.bulkIds];
                if (!ids.length) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Таңдалған ${ids.length} оқытушыны өшіруге сенімдісіз бе?`
                        : `Вы уверены, что хотите удалить выбранных преподавателей (${ids.length})?`,
                    `${tr('delete_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api('/api/tma/teachers/bulk-delete', { method: 'POST', body: { teacher_ids: ids } });
                haptic.ok();
                state.usersList = null;
                exitBulkMode(false);
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-unassign-streams') {
                const ids = [...state.bulkIds];
                const tid = state.sheetCtx?.type === 'teacher' ? state.sheetCtx.teacher?.id : null;
                if (!ids.length || !tid) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Оқытушыдан ${ids.length} пәнді шешуге сенімдісіз бе?`
                        : `Вы уверены, что хотите снять выбранные предметы (${ids.length})?`,
                    `${tr('unassign_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${tid}/unassign`, { method: 'POST', body: { item_ids: ids } });
                haptic.ok();
                exitBulkMode(false);
                applyBootstrap(d);
                await refreshActiveSheet();
                showToast(tr('unassigned_ok'), d.undo);
            } else if (act === 'open-stream') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const id = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'streams') {
                    haptic.select();
                    enterBulkMode('streams', id);
                    return;
                }
                if (!state.perms.has('assign')) return;
                haptic.tap();
                openSheet({ type: 'loading' });
                try {
                    const d = await api(`/api/tma/stream/${id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({
                            type: 'stream',
                            mode: 'quick',
                            stream: d.stream,
                            top: d.top,
                            all: d.all,
                            replaceTid: null,
                            rows: d.stream.allocations.map((a) => ({ ...a })),
                            q: '',
                        }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'open-stream-form') {
                haptic.tap();
                openSheet({
                    type: 'stream-form',
                    form: { id: null, discipline_ru: '', discipline_kk: '', groups: '', students: 25, credits: 5, semester: 1, with_lecture: true, level: 0 },
                });
            } else if (act === 'edit-current-stream') {
                haptic.tap();
                const s = state.sheetCtx.stream;
                openSheet({
                    type: 'stream-form',
                    form: {
                        id: s.id,
                        discipline_ru: s.discipline_ru || s.discipline,
                        discipline_kk: s.discipline_kk || s.discipline,
                        groups: s.groups,
                        students: s.students || 25,
                        credits: s.credits,
                        semester: s.semester,
                        with_lecture: s.with_lecture,
                        level: s.level,
                    },
                });
            } else if (act === 'sf-pick') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.discipline_ru = document.getElementById('sfDiscRu')?.value ?? f.discipline_ru;
                f.discipline_kk = document.getElementById('sfDiscKk')?.value ?? f.discipline_kk;
                f.groups = document.getElementById('sfGroups')?.value ?? f.groups;
                f.students = Number(document.getElementById('sfStudents')?.value) || f.students;
                f.credits = Number(document.getElementById('sfCredits')?.value) || f.credits;
                const fld = actEl.dataset.field;
                if (fld === 'semester') f.semester = Number(actEl.dataset.val) || 1;
                else if (fld === 'with_lecture') f.with_lecture = actEl.dataset.val === '1';
                else if (fld === 'level') f.level = Number(actEl.dataset.val) || 0;
                renderSheet();
            } else if (act === 'save-stream-form') {
                haptic.tap('medium');
                const f = state.sheetCtx.form;
                const payload = {
                    discipline_ru: document.getElementById('sfDiscRu').value,
                    discipline_kk: document.getElementById('sfDiscKk').value,
                    groups: document.getElementById('sfGroups').value,
                    students: Number(document.getElementById('sfStudents').value) || 25,
                    credits: Number(document.getElementById('sfCredits').value) || 5,
                    semester: Number(f.semester) || 1,
                    with_lecture: Boolean(f.with_lecture),
                    level: Number(f.level) || 0,
                };
                const url = f.id ? `/api/tma/streams/${f.id}` : '/api/tma/streams';
                const d = await api(url, { method: 'POST', body: payload });
                haptic.ok();
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr('saved'));
            } else if (act === 'del-stream') {
                if (actEl.dataset.armed !== '1') {
                    haptic.select();
                    state.sheetCtx.confirmDel = true;
                    renderSheet();
                    return;
                }
                haptic.tap('medium');
                const d = await api(`/api/tma/streams/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                closeSheet({ all: true });
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'open-teacher-form') {
                haptic.tap();
                const norm = state.department.norm_credits || 65;
                openSheet({
                    type: 'teacher-form',
                    hire: false,
                    form: {
                        id: null, full_name: '', position_ru: 'Старший преподаватель', degree_ru: 'Магистр',
                        rate: 1.0, target: norm, competencies: '', is_vacancy: false, role: 'teacher',
                    },
                });
            } else if (act === 'edit-teacher' || act === 'hire-vacancy') {
                haptic.tap();
                const hire = act === 'hire-vacancy';
                const t = state.teachers.find((x) => x.id === Number(actEl.dataset.id));
                if (!t) return;
                openSheet({
                    type: 'teacher-form',
                    hire,
                    confirmDel: false,
                    form: {
                        id: t.id,
                        full_name: hire ? '' : t.full_name,
                        position_ru: t.position_ru || t.position,
                        degree_ru: t.degree_ru || t.degree,
                        rate: t.rate,
                        target: t.target,
                        competencies: t.competencies || '',
                        is_vacancy: hire ? false : t.is_vacancy,
                        role: 'teacher',
                    },
                });
            } else if (act === 'open-my-profile-edit') {
                haptic.tap();
                const myTid = state.user?.teacher_id;
                const t = state.home?.teacher || (myTid ? state.teachers.find((x) => x.id === Number(myTid)) : null);
                if (t) {
                    const isSelfMode = state.user?.role !== 'admin';
                    openSheet({
                        type: 'teacher-form',
                        hire: false,
                        isSelf: isSelfMode,
                        confirmDel: false,
                        form: {
                            id: t.id,
                            full_name: t.full_name,
                            position_ru: t.position_ru || t.position,
                            degree_ru: t.degree_ru || t.degree,
                            rate: t.rate,
                            target: t.target,
                            competencies: t.competencies || '',
                            is_vacancy: false,
                            role: state.user?.role || 'teacher',
                        },
                    });
                } else {
                    openSheet({
                        type: 'user-profile-form',
                        full_name: state.user?.full_name || '',
                    });
                }
            } else if (act === 'save-user-profile') {
                haptic.tap('medium');
                const fn = document.getElementById('upFullName')?.value || '';
                const d = await api('/api/tma/profile', { method: 'POST', body: { full_name: fn } });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('profile_saved'));
            } else if (act === 'set-import-mode') {
                haptic.select();
                const mode = actEl.dataset.mode;
                state.importReplace = (mode === 'replace');
                document.querySelectorAll('.import-mode-seg button').forEach((b) => {
                    b.classList.toggle('active', b.dataset.mode === mode);
                });
                const hintEl = document.getElementById('importModeHint');
                if (hintEl) {
                    hintEl.textContent = tr(state.importReplace ? 'import_mode_replace_desc' : 'import_mode_append_desc');
                    hintEl.style.color = state.importReplace ? 'var(--err)' : 'var(--muted)';
                }
            } else if (act === 'open-import-sheet') {
                haptic.tap();
                openSheet({ type: 'import-sheet' });
            } else if (act === 'trigger-import-file') {
                haptic.tap();
                const fileInput = document.getElementById('importFileInput');
                if (fileInput) {
                    fileInput.onchange = async () => {
                        const file = fileInput.files?.[0];
                        if (!file) return;
                        const replace = Boolean(state.importReplace);
                        if (replace) {
                            const conf = window.confirm(tr('reset_confirm_empty'));
                            if (!conf) {
                                fileInput.value = '';
                                return;
                            }
                        }
                        const dropzone = document.querySelector('.import-dropzone');
                        if (dropzone) {
                            dropzone.classList.add('loading');
                            const titleEl = dropzone.querySelector('.import-dropzone-title');
                            if (titleEl) titleEl.textContent = tr('import_uploading');
                        }
                        const fd = new FormData();
                        fd.append('file', file);
                        fd.append('replace', replace ? '1' : '0');
                        try {
                            const headers = {};
                            if (INIT_DATA) headers['X-Telegram-Init-Data'] = INIT_DATA;
                            if (START_PARAM) headers['X-Telegram-Start-Param'] = START_PARAM;
                            const resp = await fetch(`/api/tma/import-workload?lang=${state.lang}`, {
                                method: 'POST',
                                headers,
                                body: fd,
                            });
                            const d = await resp.json();
                            if (!resp.ok || !d.ok) {
                                haptic.err();
                                showToast(tr('err_generic'));
                                if (dropzone) {
                                    dropzone.classList.remove('loading');
                                    const titleEl = dropzone.querySelector('.import-dropzone-title');
                                    if (titleEl) titleEl.textContent = tr('import_drop_title');
                                }
                                return;
                            }
                            haptic.ok();
                            state.usersList = null;
                            closeSheet();
                            applyBootstrap(d);
                            const sum = d.import_summary || {};
                            showToast(`${tr('import_done')}: ${sum.streams_imported || 0} / ${sum.teachers_imported || 0}`);
                        } catch (_) {
                            haptic.err();
                            showToast(tr('err_generic'));
                            if (dropzone) {
                                dropzone.classList.remove('loading');
                                const titleEl = dropzone.querySelector('.import-dropzone-title');
                                if (titleEl) titleEl.textContent = tr('import_drop_title');
                            }
                        }
                    };
                    fileInput.click();
                }
            } else if (act === 'submit-import-paste') {
                haptic.tap('medium');
                const text = document.getElementById('importPasteText')?.value || '';
                const replace = Boolean(state.importReplace);
                if (!text.trim()) {
                    showToast(tr('err_generic'));
                    return;
                }
                if (replace) {
                    const conf = window.confirm(tr('reset_confirm_empty'));
                    if (!conf) return;
                }
                const d = await api('/api/tma/import-workload', {
                    method: 'POST',
                    body: { csv_text: text, replace, filename: 'paste.csv' },
                });
                haptic.ok();
                state.usersList = null;
                closeSheet();
                applyBootstrap(d);
                const sum = d.import_summary || {};
                showToast(`${tr('import_done')}: ${sum.streams_imported || 0} / ${sum.teachers_imported || 0}`);
            } else if (act === 'reset-workspace') {
                const mode = actEl.dataset.mode || 'empty';
                const msg = tr(mode === 'empty' ? 'reset_confirm_empty' : 'reset_confirm_demo');
                if (!window.confirm(msg)) return;
                haptic.tap('medium');
                const d = await api('/api/tma/reset-workspace', { method: 'POST', body: { mode } });
                haptic.ok();
                state.usersList = null;
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'tf-vac-toggle') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.full_name = document.getElementById('tfFullName')?.value || '';
                f.target = Number(document.getElementById('tfTarget')?.value) || f.target;
                f.competencies = document.getElementById('tfComp')?.value ?? f.competencies;
                f.is_vacancy = actEl.dataset.vac === '1';
                renderSheet();
            } else if (act === 'tf-pick') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.full_name = document.getElementById('tfFullName')?.value ?? f.full_name;
                f.target = Number(document.getElementById('tfTarget')?.value) || f.target;
                f.competencies = document.getElementById('tfComp')?.value ?? f.competencies;
                const fld = actEl.dataset.field;
                if (fld === 'rate') {
                    const r = Number(actEl.dataset.val) || 1.0;
                    const norm = Number(actEl.dataset.norm) || (state.department.norm_credits || 65);
                    f.rate = r;
                    f.target = Math.round(r * norm * 10) / 10;
                } else {
                    f[fld] = actEl.dataset.val;
                }
                renderSheet();
            } else if (act === 'save-teacher-form') {
                haptic.tap('medium');
                const ctx = state.sheetCtx;
                const f = ctx.form;
                const fnVal = document.getElementById('tfFullName')?.value ?? f.full_name;
                const targetVal = document.getElementById('tfTarget')?.value;
                const compVal = document.getElementById('tfComp')?.value ?? f.competencies;
                const payload = {
                    full_name: fnVal ? fnVal.trim() : f.full_name,
                    position: f.position_ru || 'Преподаватель',
                    degree: f.degree_ru || 'Магистр',
                    rate: Number(f.rate) || 1.0,
                    target: targetVal !== undefined && targetVal !== '' ? (Number(targetVal) || 65) : (Number(f.target) || 65),
                    competencies: compVal ? compVal.trim() : (f.competencies || ''),
                    is_vacancy: f.is_vacancy,
                    role: f.role || 'teacher',
                };
                const url = f.id ? `/api/tma/teachers/${f.id}` : '/api/tma/teachers';
                const d = await api(url, { method: 'POST', body: payload });
                haptic.ok();
                const wasSelf = ctx.isSelf;
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr(wasSelf ? 'profile_saved' : 'saved'));
            } else if (act === 'logout-me') {
                const confirmed = window.confirm(tr('logout_confirm_desc'));
                if (!confirmed) return;
                haptic.tap('medium');
                try {
                    await api('/api/tma/logout-me', { method: 'POST' });
                } catch (e) {
                    // proceed even if offline
                }
                haptic.ok();
                closeSheet({ all: true });
                state.authStatus = 'unlinked';
                state.user = null;
                state.perms = new Set();
                renderAll();
            } else if (act === 'del-teacher') {
                if (actEl.dataset.armed !== '1') {
                    haptic.select();
                    state.sheetCtx.confirmDel = true;
                    renderSheet();
                    return;
                }
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                closeSheet({ all: true });
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'pick-user-role') {
                haptic.tap();
                const uid = Number(actEl.dataset.uid);
                const u = (state.usersList || []).find((x) => x.id === uid);
                if (u) openSheet({ type: 'role-picker', user: u });
            } else if (act === 'set-user-role') {
                haptic.select();
                const uid = Number(actEl.dataset.uid);
                const role = actEl.dataset.role;
                try {
                    const d = await api(`/api/tma/users/${uid}/role`, {
                        method: 'POST',
                        body: { role },
                    });
                    state.usersList = d.users;
                    closeSheet();
                    renderMain();
                    showToast(tr('saved'));
                } catch (err) {
                    haptic.err();
                    showToast(err.code === 'last_admin' ? tr('err_last_admin') : tr('err_generic'));
                }
            } else if (act === 'open-user-form') {
                haptic.tap();
                openSheet({ type: 'user-form', form: { full_name: '', role: 'viewer', teacher_id: null } });
            } else if (act === 'uf-pick-role') {
                haptic.select();
                const uf = state.sheetCtx.form;
                uf.full_name = document.getElementById('ufName')?.value ?? uf.full_name;
                uf.role = actEl.dataset.val;
                renderSheet();
            } else if (act === 'uf-pick-teacher') {
                haptic.select();
                const uf = state.sheetCtx.form;
                uf.full_name = document.getElementById('ufName')?.value ?? uf.full_name;
                uf.teacher_id = actEl.dataset.tid ? Number(actEl.dataset.tid) : null;
                if (uf.teacher_id && !uf.full_name.trim()) {
                    const t = (state.teachers || []).find((x) => x.id === uf.teacher_id);
                    if (t) uf.full_name = t.full_name;
                }
                renderSheet();
            } else if (act === 'save-user-form') {
                haptic.tap('medium');
                const uf = state.sheetCtx.form || {};
                const fullName = document.getElementById('ufName')?.value || uf.full_name || '';
                const role = uf.role || 'viewer';
                const tid = role === 'teacher' ? (uf.teacher_id || null) : null;
                const d = await api('/api/tma/users', {
                    method: 'POST',
                    body: { full_name: fullName, role, teacher_id: tid },
                });
                haptic.ok();
                state.usersList = d.users;
                closeSheet();
                renderMain();
                showToast(tr('saved'));
            } else if (act === 'del-user') {
                haptic.tap('medium');
                const d = await api(`/api/tma/users/${actEl.dataset.id}`, { method: 'DELETE' });
                state.usersList = d.users;
                renderMain();
                showToast(tr('deleted'));
            } else if (act === 'open-dept-sheet') {
                haptic.tap();
                openSheet({ type: 'dept-form' });
            } else if (act === 'save-dept-form') {
                haptic.tap('medium');
                const d = await api('/api/tma/department', {
                    method: 'POST',
                    body: {
                        name_ru: document.getElementById('dfNameRu').value,
                        name_kk: document.getElementById('dfNameKk').value,
                        academic_year: document.getElementById('dfYear').value,
                        norm_credits: Number(document.getElementById('dfNorm').value) || 65,
                    },
                });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'sheet-mode') {
                haptic.select();
                state.sheetCtx.mode = actEl.dataset.mode;
                if (state.sheetCtx.mode === 'split' && !state.sheetCtx.rows.length && state.sheetCtx.top[0]) {
                    const top0 = state.sheetCtx.top[0];
                    state.sheetCtx.rows = [{ teacher_id: top0.teacher_id, short_name: top0.short_name, credits: state.sheetCtx.stream.credits }];
                }
                renderSheet();
            } else if (act === 'pick-replace-target') {
                if (e.target.dataset.action === 'remove-one-share') return;
                haptic.select();
                const clickedTid = Number(actEl.dataset.tid);
                state.sheetCtx.replaceTid = state.sheetCtx.replaceTid === clickedTid ? null : clickedTid;
                renderSheet();
            } else if (act === 'remove-one-share') {
                e.stopPropagation();
                haptic.tap('medium');
                const tid = Number(actEl.dataset.tid);
                const s = state.sheetCtx.stream;
                const next = s.allocations.filter((a) => a.teacher_id !== tid);
                if (actEl.tagName === 'BUTTON') {
                    actEl.className = 'btn btn-ghost btn-sm';
                    actEl.dataset.action = 'quick-assign';
                    actEl.textContent = tr('add_to_stream');
                    actEl.disabled = true;
                }
                try {
                    const d = await api('/api/tma/allocations', { method: 'POST', body: { item_id: s.id, allocations: next } });
                    haptic.ok();
                    applyBootstrap(d);
                    const cands = await api(`/api/tma/stream/${s.id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                        state.sheetCtx.stream = cands.stream;
                        if (state.sheetCtx.top) {
                            const byId = new Map((cands.all || []).map((c) => [c.teacher_id, c]));
                            state.sheetCtx.top = state.sheetCtx.top.map((old) => byId.get(old.teacher_id) || old);
                        } else {
                            state.sheetCtx.top = cands.top;
                        }
                        state.sheetCtx.all = cands.all;
                        state.sheetCtx.rows = cands.stream.allocations.map((a) => ({ ...a }));
                        state.sheetCtx.replaceTid = null;
                        renderSheet();
                    }
                } catch (err) {
                    if (actEl.tagName === 'BUTTON') {
                        actEl.disabled = false;
                        actEl.className = 'btn btn-ok btn-sm';
                        actEl.dataset.action = 'remove-one-share';
                        actEl.textContent = tr('in_stream');
                    }
                    showToast(err.message || tr('error'));
                }
            } else if (act === 'clear-stream') {
                haptic.tap('medium');
                const sid = state.sheetCtx.stream.id;
                const d = await api('/api/tma/allocations', {
                    method: 'POST',
                    body: { item_id: sid, allocations: [] },
                });
                haptic.ok();
                applyBootstrap(d);
                const cands = await api(`/api/tma/stream/${sid}/candidates`);
                if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                    state.sheetCtx.stream = cands.stream;
                    state.sheetCtx.top = cands.top;
                    state.sheetCtx.all = cands.all;
                    state.sheetCtx.rows = [];
                    state.sheetCtx.replaceTid = null;
                    renderSheet();
                }
                showToast(tr('saved'), d.undo);
            } else if (act === 'quick-assign') {
                haptic.tap('medium');
                const tid = Number(actEl.dataset.tid);
                const s = state.sheetCtx.stream;
                const body = { item_id: s.id, teacher_id: tid };
                if (state.sheetCtx.replaceTid) {
                    body.replace_teacher_id = state.sheetCtx.replaceTid;
                }
                if (actEl.tagName === 'BUTTON') {
                    actEl.className = 'btn btn-ok btn-sm';
                    actEl.dataset.action = 'remove-one-share';
                    actEl.textContent = tr('in_stream');
                    actEl.disabled = true;
                }
                try {
                    const d = await api('/api/tma/assign', { method: 'POST', body });
                    haptic.ok();
                    applyBootstrap(d);
                    const cands = await api(`/api/tma/stream/${s.id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                        state.sheetCtx.stream = cands.stream;
                        if (state.sheetCtx.top) {
                            const byId = new Map((cands.all || []).map((c) => [c.teacher_id, c]));
                            state.sheetCtx.top = state.sheetCtx.top.map((old) => byId.get(old.teacher_id) || old);
                        } else {
                            state.sheetCtx.top = cands.top;
                        }
                        state.sheetCtx.all = cands.all;
                        state.sheetCtx.rows = cands.stream.allocations.map((a) => ({ ...a }));
                        state.sheetCtx.replaceTid = null;
                        renderSheet();
                    }
                } catch (err) {
                    if (actEl.tagName === 'BUTTON') {
                        actEl.disabled = false;
                        actEl.className = 'btn btn-ghost btn-sm';
                        actEl.dataset.action = 'quick-assign';
                        actEl.textContent = tr('add_to_stream');
                    }
                    showToast(err.message || tr('error'));
                }
            } else if (act === 'split-step') {
                haptic.select();
                const row = state.sheetCtx.rows[Number(actEl.dataset.idx)];
                row.credits = Math.max(0.5, Math.round((Number(row.credits) + Number(actEl.dataset.delta)) * 2) / 2);
                renderSheet();
            } else if (act === 'split-rm') {
                haptic.tap();
                state.sheetCtx.rows.splice(Number(actEl.dataset.idx), 1);
                renderSheet();
            } else if (act === 'split-add-btn') {
                haptic.select();
                const tid = Number(actEl.dataset.tid);
                const t = state.teachers.find((x) => x.id === tid);
                if (t) {
                    const used = state.sheetCtx.rows.reduce((a, r) => a + Number(r.credits), 0);
                    const rem = Math.max(0.5, Math.round((state.sheetCtx.stream.credits - used) * 10) / 10);
                    state.sheetCtx.rows.push({ teacher_id: t.id, short_name: t.short_name, credits: rem });
                    renderSheet();
                }
            } else if (act === 'split-preset') {
                haptic.select();
                const n = Number(actEl.dataset.parts);
                const total = state.sheetCtx.stream.credits;
                while (state.sheetCtx.rows.length < n) {
                    const taken = new Set(state.sheetCtx.rows.map((r) => r.teacher_id));
                    const cand = (state.sheetCtx.all || []).find((c) => !taken.has(c.teacher_id));
                    if (!cand) break;
                    state.sheetCtx.rows.push({ teacher_id: cand.teacher_id, short_name: cand.short_name, credits: 0.5 });
                }
                state.sheetCtx.rows = state.sheetCtx.rows.slice(0, n);
                const share = Math.floor((total / state.sheetCtx.rows.length) * 2) / 2;
                state.sheetCtx.rows.forEach((r, idx) => {
                    r.credits = idx === 0 ? Math.round((total - share * (state.sheetCtx.rows.length - 1)) * 10) / 10 : share;
                });
                renderSheet();
            } else if (act === 'split-fill') {
                haptic.select();
                const rows = state.sheetCtx.rows;
                if (rows.length) {
                    const others = rows.slice(0, -1).reduce((a, r) => a + Number(r.credits), 0);
                    rows[rows.length - 1].credits = Math.max(0.5, Math.round((state.sheetCtx.stream.credits - others) * 10) / 10);
                    renderSheet();
                }
            } else if (act === 'split-save') {
                haptic.tap('medium');
                const d = await api('/api/tma/allocations', {
                    method: 'POST',
                    body: { item_id: state.sheetCtx.stream.id, allocations: state.sheetCtx.rows },
                });
                haptic.ok();
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr('saved'), d.undo);
            } else if (act === 'open-bulk-sheet') {
                haptic.tap();
                openSheet({ type: 'bulk' });
            } else if (act === 'exec-bulk') {
                haptic.tap('medium');
                const d = await api('/api/tma/bulk-assign', {
                    method: 'POST',
                    body: { item_ids: [...state.bulkIds], teacher_id: Number(actEl.dataset.tid), mode: 'smart' },
                });
                haptic.ok();
                exitBulkMode(false);
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'open-teacher') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const tid = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'teachers') {
                    haptic.select();
                    enterBulkMode('teachers', tid);
                    return;
                }
                haptic.tap();
                openSheet({ type: 'loading' });
                try {
                    const d = await api(`/api/tma/teacher/${tid}`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({ type: 'teacher', teacher: d.teacher, streams: d.streams }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'swipe-del-teacher') {
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                state.usersList = null;
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'swipe-unassign-stream') {
                haptic.tap('medium');
                const sid = Number(actEl.dataset.id);
                const tid = Number(actEl.dataset.tid || state.sheetCtx?.teacher?.id);
                if (!sid || !tid) return;
                const d = await api(`/api/tma/teachers/${tid}/unassign`, { method: 'POST', body: { item_ids: [sid] } });
                haptic.ok();
                applyBootstrap(d);
                await refreshActiveSheet();
                showToast(tr('unassigned_ok'), d.undo);
            } else if (act === 'jump-stream') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const id = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'teacher-streams') {
                    haptic.select();
                    enterBulkMode('teacher-streams', id);
                    return;
                }
                haptic.tap();
                openSheet({ type: 'loading' });
                try {
                    const d = await api(`/api/tma/stream/${id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({
                            type: 'stream',
                            mode: 'quick',
                            stream: d.stream,
                            top: d.top,
                            all: d.all,
                            replaceTid: d.stream.allocations[0]?.teacher_id || null,
                            rows: d.stream.allocations.map((a) => ({ ...a })),
                            q: '',
                        }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'preview-form2') {
                haptic.tap();
                const tid = Number(actEl.dataset.id);
                const tObj = state.teachers.find((t) => t.id === tid);
                const title = tObj ? `${tObj.short_name} · Форма №2` : 'Индивидуальный план';
                const pdfUrl = `/api/tma/pdf/form2/${tid}.pdf?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
                await openA4Preview(`/api/tma/sheet/form2/${tid}`, pdfUrl, `forma_2_${tid}.pdf`, title);
            } else if (act === 'preview-form3') {
                haptic.tap();
                const pdfUrl = `/api/tma/pdf/form3.pdf?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
                await openA4Preview('/api/tma/sheet/form3', pdfUrl, 'forma_3_kafedra.pdf', 'Сводная Форма №3');
            } else if (act === 'close-a4') {
                haptic.tap();
                closeA4Preview();
            } else if (act === 'share-a4-pdf' || act === 'download-a4-pdf') {
                haptic.tap('medium');
                const fullUrl = location.origin + state.a4PdfUrl;
                if (navigator.share && navigator.canShare) {
                    navigator.share({
                        title: document.getElementById('a4Title')?.textContent || state.a4PdfName,
                        url: fullUrl,
                    }).catch(() => downloadExternal(state.a4PdfUrl, state.a4PdfName));
                } else if (tg?.openLink) {
                    tg.openLink(fullUrl);
                } else {
                    downloadExternal(state.a4PdfUrl, state.a4PdfName);
                }
            } else if (act === 'apply-one-sug') {
                haptic.tap('medium');
                const sg = state.suggestions[Number(actEl.dataset.idx)];
                const d = sg.from_teacher
                    ? await api('/api/tma/transfer', {
                        method: 'POST',
                        body: { item_id: sg.stream.id, from_teacher_id: sg.from_teacher.teacher_id, to_teacher_id: sg.candidate.teacher_id },
                    })
                    : await api('/api/tma/assign', {
                        method: 'POST',
                        body: { item_id: sg.stream.id, teacher_id: sg.candidate.teacher_id },
                    });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'apply-all-plan') {
                haptic.tap('medium');
                const actions = state.suggestions.map((sg) => ({
                    item_id: sg.stream.id,
                    teacher_id: sg.candidate.teacher_id,
                    from_teacher_id: sg.from_teacher?.teacher_id || null,
                }));
                const d = await api('/api/tma/apply-plan', { method: 'POST', body: { actions } });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'undo' && state.lastUndo) {
                haptic.tap('medium');
                const snap = state.lastUndo;
                state.lastUndo = null;
                const d = await api('/api/tma/undo', { method: 'POST', body: { snapshot: snap } });
                applyBootstrap(d);
                showToast(tr('undone'));
            } else if (act === 'hub-tab') {
                haptic.select();
                state.hubTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'bal-tab') {
                haptic.select();
                state.balTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'goto-free-streams') {
                haptic.select();
                state.tab = 'streams';
                state.streamStatus = 'free';
                state.streamSem = '';
                state.streamSplit = false;
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'goto-teachers-filter') {
                haptic.select();
                state.tab = 'teachers';
                state.teacherFilter = actEl.dataset.val || 'all';
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'resolve-req') {
                haptic.tap('medium');
                const d = await api(`/api/tma/inbox/${actEl.dataset.id}`, {
                    method: 'POST',
                    body: { status: actEl.dataset.status },
                });
                state.inboxItems = d.items;
                state.inboxPending = d.items.filter((x) => x.status === 'pending').length;
                renderAll();
            } else if (act === 'copy-invite') {
                haptic.ok();
                await navigator.clipboard?.writeText(actEl.dataset.link);
                showToast(tr('copied'));
            } else if (act === 'copy-all-invites') {
                haptic.ok();
                const list = (state.usersList || []).filter((u) => !u.linked && u.invite_link);
                const text = list.map((u) => {
                    const nm = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
                    return `${nm}: ${u.invite_link}`;
                }).join('\n');
                if (text) {
                    await navigator.clipboard?.writeText(text);
                    showToast(tr('all_invites_copied'));
                } else {
                    showToast(tr('copied'));
                }
            } else if (act === 'share-invite') {
                haptic.tap();
                const text = `Ссылка входа в UniLoad (${actEl.dataset.name}):`;
                const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(actEl.dataset.link)}&text=${encodeURIComponent(text)}`;
                if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
                else window.open(shareUrl, '_blank');
            } else if (act === 'unlink-user') {
                haptic.tap('medium');
                const d = await api(`/api/tma/users/${actEl.dataset.id}/unlink`, { method: 'POST' });
                state.usersList = d.users;
                renderMain();
            } else if (act === 'confirm-my-load') {
                haptic.ok();
                const d = await api('/api/tma/my/request', {
                    method: 'POST',
                    body: { kind: 'approve_load', message: tr('my_confirmed') },
                });
                applyBootstrap(d);
                showToast(tr('my_confirmed'));
            } else if (act === 'open-note-sheet') {
                haptic.tap();
                openSheet({ type: 'note' });
            } else if (act === 'submit-note') {
                const msg = document.getElementById('teacherNoteText')?.value || '';
                const d = await api('/api/tma/my/request', { method: 'POST', body: { kind: 'comment', message: msg } });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'onb-tab') {
                haptic.select();
                state.onbTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'onb-mode') {
                haptic.select();
                state.onbMode = actEl.dataset.val;
                renderMain();
            } else if (act === 'redeem-invite') {
                const code = (document.getElementById('inviteCodeInput')?.value || '').trim();
                if (!code) {
                    haptic.err();
                    showToast(tr('err_invalid_invite'));
                    return;
                }
                const d = await api('/api/tma/redeem-invite', { method: 'POST', body: { code } });
                haptic.ok();
                applyBootstrap(d);
            } else if (act === 'claim-admin') {
                const d = await api('/api/tma/claim-admin', { method: 'POST' });
                haptic.ok();
                applyBootstrap(d);
            } else if (act === 'setup-workspace') {
                const fullName = document.getElementById('setupFioInput')?.value || '';
                const deptName = document.getElementById('setupDeptInput')?.value || '';
                const cleanCheck = document.getElementById('setupCleanCheck');
                const cleanSlate = cleanCheck ? Boolean(cleanCheck.checked) : (state.onbMode === 'clean');
                const d = await api('/api/tma/setup-workspace', {
                    method: 'POST',
                    body: { full_name: fullName, dept_name: deptName, clean_slate: cleanSlate },
                });
                haptic.ok();
                applyBootstrap(d);
                if (cleanSlate) {
                    openSheet({ type: 'import-sheet' });
                }
            } else if (act === 'dev-pick') {
                haptic.tap();
                const d = await api('/api/tma/dev-login', { method: 'POST', body: { user_id: Number(actEl.dataset.id) } });
                closeSheet();
                applyBootstrap(d);
            } else if (act === 'ext-download') {
                haptic.tap();
                downloadExternal(actEl.dataset.url, actEl.dataset.fn || 'export.csv');
            }
        } catch (err) {
            haptic.err();
            if (err.code === 'over_capacity') showToast(tr('err_over'));
            else if (err.code === 'last_admin') showToast(tr('err_last_admin'));
            else if (err.code === 'invalid_invite') showToast(tr('err_invalid_invite'));
            else showToast(tr('err_generic'));
        }
    });

    document.addEventListener('input', (e) => {
        if (e.target.id === 'searchInput') {
            state.search = e.target.value;
            document.getElementById('searchClear').style.display = state.search ? 'block' : 'none';
            renderMain();
        } else if (e.target.dataset.action === 'sheet-search' && state.sheetCtx) {
            state.sheetCtx.q = e.target.value;
            const box = document.getElementById('sheetAllTeachersList');
            if (box) {
                box.innerHTML = renderSheetCandidatesHtml(state.sheetCtx);
            }
        } else if (e.target.dataset.action === 'split-input' && state.sheetCtx) {
            const idx = Number(e.target.dataset.idx);
            state.sheetCtx.rows[idx].credits = Math.max(0.5, Number(e.target.value) || 0.5);
        }
    });

    document.getElementById('searchClear')?.addEventListener('click', () => {
        state.search = '';
        document.getElementById('searchInput').value = '';
        document.getElementById('searchClear').style.display = 'none';
        renderMain();
    });

    // Virtual Keyboard Handling
    (() => {
        let baseHeight = Math.max(window.innerHeight || 0, window.visualViewport?.height || 0);
        const isTextField = (el) => el && (
            (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type))
            || el.tagName === 'TEXTAREA'
        );
        const updateKb = () => {
            const vvH = window.visualViewport?.height || window.innerHeight;
            if (vvH > baseHeight) baseHeight = vvH;
            const shrunk = baseHeight - vvH > 110;
            document.documentElement.classList.toggle('kb-open', shrunk || isTextField(document.activeElement));
        };
        document.addEventListener('focusin', (e) => {
            if (isTextField(e.target)) document.documentElement.classList.add('kb-open');
        });
        document.addEventListener('focusout', () => setTimeout(updateKb, 90));
        window.visualViewport?.addEventListener('resize', updateKb);
        window.addEventListener('resize', updateKb);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.id === 'searchInput') {
                e.preventDefault();
                e.target.blur();
            }
        });
        document.getElementById('appScroll')?.addEventListener('touchmove', () => {
            const s = document.getElementById('searchInput');
            if (s && document.activeElement === s) s.blur();
        }, { passive: true });
    })();

    // Unified Gesture Engine: Horizontal Swipe-Left (Delete/Unassign) + Long-Press (450ms Multi-Select)
    // Cancels both swipe and long-press if vertical movement |dy| > 8px so vertical scrolling is never blocked.
    (() => {
        const LONG_PRESS_MS = 450;
        const SCROLL_CANCEL_PX = 8;

        let cell = null, card = null, sx = 0, sy = 0, dx = 0, base = 0, lock = null, raf = 0, lpTimer = 0, cardW = 320, isFullSwipe = false;

        const clearLp = () => {
            if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; }
        };

        const closeAllSwiped = (exceptCell = null) => {
            document.querySelectorAll('.swipe-card.swiped, .swipe-card.swiping').forEach((c) => {
                const uc = c.querySelector('[data-swipeable="1"]');
                if (uc !== exceptCell) {
                    c.classList.remove('swiped', 'swiping');
                    if (uc) {
                        uc.classList.remove('swiped');
                        uc.style.transition = '';
                        uc.style.transform = '';
                    }
                }
            });
        };

        const triggerLongPress = (targetEl) => {
            if (!targetEl || !state.perms.has('assign')) return;
            const scope = targetEl.dataset.scope;
            const id = Number(targetEl.dataset.id);
            if (!scope || !id) return;
            closeAllSwiped();
            state.lastLongPressAt = Date.now();
            tg?.HapticFeedback?.impactOccurred?.('medium');
            enterBulkMode(scope, id);
        };

        const renderSwipe = () => {
            raf = 0;
            if (!cell) return;
            cell.style.transform = `translate3d(${dx}px, 0, 0)`;
        };

        const cleanupCellListeners = () => {
            clearLp();
            if (raf) { cancelAnimationFrame(raf); raf = 0; }
            if (cell) {
                cell.removeEventListener('touchmove', onCellTouchMove);
                cell.removeEventListener('touchend', onCellTouchEnd);
                cell.removeEventListener('touchcancel', onCellTouchEnd);
            }
            cell = null;
            card = null;
            lock = null;
        };

        const onCellTouchMove = (e) => {
            if (!cell || !card) return;
            const mx = e.touches[0].clientX - sx;
            const my = e.touches[0].clientY - sy;

            if (Math.abs(my) > SCROLL_CANCEL_PX) {
                clearLp();
                if (!lock) {
                    lock = 'y';
                    cleanupCellListeners();
                    return;
                }
            }
            if (Math.abs(mx) > SCROLL_CANCEL_PX) {
                clearLp();
            }

            if (!cell.hasAttribute('data-swipeable') || state.bulkMode) return;

            if (!lock) {
                if (Math.abs(mx) < 6 && Math.abs(my) < 6) return;
                if (Math.abs(mx) > Math.abs(my) * 1.25 && (mx < 0 || base < 0)) {
                    lock = 'x';
                    clearLp();
                    sx = e.touches[0].clientX;
                    cell.style.transition = 'none';
                    card.classList.add('swiping');
                } else {
                    lock = 'y';
                    cleanupCellListeners();
                    return;
                }
            }
            if (lock !== 'x') return;
            if (e.cancelable) e.preventDefault();
            const fullThreshold = Math.max(150, Math.round(cardW * 0.52));
            dx = Math.max(-cardW, Math.min(0, base + (e.touches[0].clientX - sx)));
            const nowFull = dx <= -fullThreshold;
            if (nowFull !== isFullSwipe) {
                isFullSwipe = nowFull;
                card.classList.toggle('full-swipe', isFullSwipe);
                if (isFullSwipe) tg?.HapticFeedback?.impactOccurred?.('heavy');
            }
            if (!raf) raf = requestAnimationFrame(renderSwipe);
        };

        const onCellTouchEnd = () => {
            clearLp();
            if (raf) { cancelAnimationFrame(raf); raf = 0; }
            if (lock === 'x') {
                state.lastSwipeAt = Date.now();
                if (cell && card) {
                    cell.style.transition = '';
                    card.classList.remove('swiping');
                    if (isFullSwipe) {
                        const delBtn = card.querySelector('.swipe-del-btn');
                        const targetCard = card;
                        targetCard.style.maxHeight = `${targetCard.offsetHeight}px`;
                        cell.style.transform = `translate3d(-${cardW}px, 0, 0)`;
                        requestAnimationFrame(() => targetCard.classList.add('collapsing'));
                        cleanupCellListeners();
                        setTimeout(() => { if (delBtn) delBtn.click(); }, 180);
                        return;
                    }
                    card.classList.remove('full-swipe');
                    if (dx < -34) {
                        cell.classList.add('swiped');
                        card.classList.add('swiped');
                        cell.style.transform = 'translate3d(-82px, 0, 0)';
                    } else {
                        cell.classList.remove('swiped');
                        card.classList.remove('swiped');
                        cell.style.transform = '';
                    }
                }
            }
            isFullSwipe = false;
            cleanupCellListeners();
        };

        document.addEventListener('touchstart', (e) => {
            const target = e.target.closest('[data-swipeable="1"], [data-selectable="1"]');
            if (!e.target.closest('.swipe-del-btn')) closeAllSwiped(target);
            cleanupCellListeners();
            if (!target || e.target.closest('button')) return;

            cell = target;
            card = target.closest('.swipe-card');
            cardW = card ? (card.offsetWidth || 320) : 320;
            isFullSwipe = false;
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
            base = cell.classList.contains('swiped') ? -82 : 0;
            dx = base;
            lock = null;

            if (target.dataset.selectable === '1' && state.perms.has('assign')) {
                const capturedTarget = target;
                lpTimer = setTimeout(() => {
                    lpTimer = 0;
                    if (lock === 'x' || lock === 'y') return;
                    cleanupCellListeners();
                    triggerLongPress(capturedTarget);
                }, LONG_PRESS_MS);
            }

            if (card) {
                cell.addEventListener('touchmove', onCellTouchMove, { passive: false });
                cell.addEventListener('touchend', onCellTouchEnd, { passive: true });
                cell.addEventListener('touchcancel', onCellTouchEnd, { passive: true });
            }
        }, { passive: true });

        document.addEventListener('contextmenu', (e) => {
            const target = e.target.closest('[data-selectable="1"]');
            if (target && state.perms.has('assign') && !e.target.closest('button')) {
                e.preventDefault();
                cleanupCellListeners();
                triggerLongPress(target);
            }
        });
    })();

    api('/api/tma/bootstrap').then(applyBootstrap).catch(() => {
        document.getElementById('mainScreen').innerHTML = `<div class="empty-state">Ошибка подключения</div>`;
    });
})();

/**
 * assets/js/admin-home-avatar/02-admin-home-avatar.js — split from admin-home-avatar.js
 */

    if (toggle) {
        toggle.addEventListener('click', function (e) {
            e.stopPropagation();
            if (menu && menu.hidden) openMenu();
            else closeMenu();
        });
    }

    document.addEventListener('click', function (e) {
        if (!wrap.contains(e.target)) closeMenu();
    });

    if (uploadBtn && fileInput) {
        uploadBtn.addEventListener('click', function () {
            fileInput.click();
        });
        fileInput.addEventListener('change', function () {
            if (!fileInput.files || !fileInput.files[0]) return;
            var fd = new FormData();
            fd.append('avatar_upload', fileInput.files[0]);
            uploadBtn.disabled = true;
            saveAvatar(fd, true).then(function (data) {
                uploadBtn.disabled = false;
                fileInput.value = '';
                if (!data || !data.success) {
                    alert((data && data.error) || 'Upload failed');
                    return;
                }
                applyAvatar(
                    data.avatar_html || renderAvatarHtml(data.avatar),
                    data.avatar,
                    '',
                    data.avatar_upload || ''
                );
                closeMenu();
            }).catch(function () {
                uploadBtn.disabled = false;
                fileInput.value = '';
                alert('Upload failed');
            });
        });
    }

    if (galleryBtn) galleryBtn.addEventListener('click', openGallery);
    if (galleryBackdrop) galleryBackdrop.addEventListener('click', closeGallery);
    if (galleryClose) galleryClose.addEventListener('click', closeGallery);
    if (galleryCancel) galleryCancel.addEventListener('click', closeGallery);

    galleryTabs.forEach(function (tabBtn) {
        tabBtn.addEventListener('click', function () {
            setGalleryTab(tabBtn.getAttribute('data-gallery-tab') || 'all');
        });
    });

    galleryItems().forEach(function (btn) {
        btn.addEventListener('click', function () {
            var preset = btn.getAttribute('data-avatar-preset') || '';
            var upload = btn.getAttribute('data-avatar-upload') || '';
            if (!preset && !upload) return;
            setGallerySelection(preset, upload);
        });
    });

    if (gallerySave) {
        gallerySave.addEventListener('click', function () {
            if (!selectedPreset && !selectedUpload) return;
            gallerySave.disabled = true;
            var payload = selectedUpload
                ? { avatar_upload: selectedUpload }
                : { avatar_preset: selectedPreset };
            saveAvatar(payload, false).then(function (data) {
                gallerySave.disabled = false;
                if (!data || !data.success) {
                    alert((data && data.error) || 'Unable to update avatar');
                    return;
                }
                applyAvatar(
                    data.avatar_html || renderAvatarHtml(data.avatar),
                    data.avatar,
                    data.avatar_preset || selectedPreset,
                    data.avatar_upload || selectedUpload
                );
                closeGallery();
            }).catch(function () {
                gallerySave.disabled = false;
                alert('Unable to update avatar');
            });
        });
    }

document.addEventListener("click", function (event) {
    const editButton = event.target.closest(".edit-toggle");
    const cancelButton = event.target.closest(".cancel-edit");

    if (editButton) {
        const formId = editButton.getAttribute("aria-controls");
        const editForm = document.getElementById(formId);
        const opening = editForm.hidden;

        editForm.hidden = !opening;
        editButton.setAttribute("aria-expanded", String(opening));
        editButton.textContent = opening ? "Close editor" : "Edit";

        if (opening) {
            editForm.querySelector('input[name="title"]').focus();
        }
    }

    if (cancelButton) {
        const editForm = cancelButton.closest(".edit-form");
        editForm.hidden = true;
        const editButtonForForm = document.querySelector(
            `[aria-controls="${editForm.id}"]`,
        );
        editButtonForForm.setAttribute("aria-expanded", "false");
        editButtonForForm.textContent = "Edit";
    }
});

document.addEventListener("submit", function (event) {
    const form = event.target;
    const confirmMessage = form.dataset.confirm;

    if (confirmMessage && !window.confirm(confirmMessage)) {
        event.preventDefault();
        return;
    }

    const button = form.querySelector('button[type="submit"]');
    if (button && form.dataset.loadingLabel) {
        button.disabled = true;
        button.classList.add("is-loading");
        button.textContent = form.dataset.loadingLabel;
    }
});

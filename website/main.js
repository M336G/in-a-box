Dropzone.autoDiscover = false;

const resultsContainer = document.getElementById("results");

const myDropzone = new Dropzone("#my-dropzone", {
    url: "/",
    paramName: "file",
    maxFilesize: 1024,
    parallelUploads: 5,
    uploadMultiple: false,
    autoProcessQueue: true,
    addRemoveLinks: false,
    createImageThumbnails: false,

    sending(file, xhr, formData) {
        xhr.open("POST", "http://localhost:9832/upload");
        formData.append("expiration", document.querySelector("input[name='expiration-files']:checked").value);
    },

    addedfile(file) {
        file._resultBox = addPending(file.name);
    },

    uploadprogress(file, progress) {
        if (file._resultBox) {
            const bar = file._resultBox.querySelector(".progress-fill");
            const label = file._resultBox.querySelector(".progress-label");

            if (bar)
                bar.style.width = progress + "%";
            if (label)
                label.textContent = Math.round(progress) + "%";
        }
    },

    success(file, responseText) {
        if (file._resultBox) {
            resolveSuccess(file._resultBox, responseText.trim());
        }
    },

    error(file, errorMessage) {
        const msg = typeof errorMessage === "string"
            ? errorMessage
            : (errorMessage.error || "Unknown error");
        if (file._resultBox) {
            resolveError(file._resultBox, msg);
        }
    }
});

function addPending(filename) {
    const box = document.createElement("div");
    box.className = "result-success result-pending";
    box.innerHTML = `
        <div class="result-filename">${filename}</div>
        <div class="progress-bar">
            <div class="progress-fill"></div>
        </div>
        <div class="progress-label">0%</div>
    `;
    resultsContainer.appendChild(box);
    return box;
}

function resolveSuccess(box, link) {
    box.classList.remove("result-pending");
    box.innerHTML = `<a href="${link}" target="_blank">${link}</a>`;
}

function resolveError(box, message) {
    box.classList.remove("result-pending");
    box.classList.remove("result-success");
    box.classList.add("result-error");
    box.textContent = message;
}
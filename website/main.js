const uploadForm = document.getElementById("upload-form");
const resultsContainer = document.getElementById("results");
const uploadingText = document.getElementById("uploading-text");

uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const expiration = document.querySelector("input[name='expiration-files']:checked").value;
    const uploadedFilesInput = document.getElementById("uploaded-files");
    const files = uploadedFilesInput.files;

    for (const file of files) {
        uploadingText.hidden = false;

        if (file.size > 1024 * 1024 * 512) {
            addError(`${file.name} (client): File exceeds 500 MB limit`);
            continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("expiration", expiration);

        try {
            const uploadReq = await fetch("https://inabox.moe/upload", {
                method: "POST",
                body: formData
            });

            const responseText = await uploadReq.text();

            if (!uploadReq.ok) {
                addError(`${file.name} (${uploadReq.status}): ${responseText}`);
                continue;
            }

            addSuccess(file.name, responseText);
        } catch (error) {
            addError(`${file.name} (network): ${error.message}`);
        }
    }
});

function addSuccess(filename, link) {
    uploadingText.hidden = true;

    const box = document.createElement("div");
    box.className = "result-success";

    const anchor = document.createElement("a");
    anchor.href = link;
    anchor.target = "_blank";
    anchor.textContent = link;

    box.appendChild(anchor);
    resultsContainer.appendChild(box);
}

function addError(message) {
    uploadingText.hidden = true;

    const box = document.createElement("div");
    box.className = "result-error";
    box.textContent = message;
    resultsContainer.appendChild(box);
}
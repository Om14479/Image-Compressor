(function () {
  let originalImage,
    preivewImage,
    ogRatio,
    blobURL,
    isNa,
    lastTargetSizeBytes,
    cropper;

  const { jsPDF } = window.jspdf;
  let $ = (selector) => document.querySelector(selector);

  let setNaturalDimension = () => {
    let { naturalWidth, naturalHeight } = originalImage;
    ogRatio = naturalWidth / naturalHeight;
    $("#width").value = naturalWidth;
    $("#height").value = naturalHeight;
    $(".original-dimension").textContent = $(".resized-dimension").textContent =
      `${naturalWidth} x ${naturalHeight}`;
  };

  let sizeFormat = (bytes) => {
    let kb = Math.floor((bytes / 1024) * 100) / 100;
    return kb >= 1024
      ? Math.floor((kb / 1024) * 100) / 100 + " MB"
      : kb + " KB";
  };

  $("#filepicker").addEventListener("change", (e) => {
    // Getting first selected file
    let file = e.target.files[0];

    // Return if user hasn't selected any file
    if (!file) return;

    // Converting file to image preview src
    const imageURL = URL.createObjectURL(file);
    preivewImage = new Image();
    preivewImage.src = imageURL;

    $(".preview").innerHTML = "";
    $(".preview").appendChild(preivewImage);
    $(".crop-actions").hidden = false;

    preivewImage.onload = () => {
      // Destroy previous cropper instance if it exists
      if (cropper) {
        cropper.destroy();
      }
      // Initialize Cropper.js
      cropper = new Cropper(preivewImage, {
        aspectRatio: NaN, // Free aspect ratio
        viewMode: 1, // Restrict crop box to be within the canvas
      });
    };

    // Reset info
    $(".original-size").textContent = $(".cur-size").textContent = sizeFormat(
      file.size,
    );
    $(".compressed-size").textContent = "N/A";
    $(".quality-level").textContent = "100%";
    $("#compressor").value = 1;

    lastTargetSizeBytes = null; // Reset target size on new image upload
    $("#recrop").hidden = true; // Hide re-crop button on new upload
    originalImage = null; // Clear original image until crop is applied or skipped
    isNa = true;
  });

  $("#apply-crop").addEventListener("click", () => {
    if (!cropper) return;

    // Get the cropped canvas from cropper.js
    const croppedCanvas = cropper.getCroppedCanvas();

    // Create a new Image object from the cropped canvas
    originalImage = new Image();
    originalImage.src = croppedCanvas.toDataURL();

    originalImage.onload = () => {
      // Update the blobURL to the cropped image data
      croppedCanvas.toBlob((blob) => {
        blobURL = URL.createObjectURL(blob);
        $(".original-size").textContent = sizeFormat(blob.size);
        $(".cur-size").textContent = sizeFormat(blob.size);
      });

      // Update dimensions and reset the UI for the new cropped image
      setNaturalDimension();
      resizeAndCompress(true);

      // Destroy the cropper and show the final cropped image
      cropper.destroy();
      $(".preview").innerHTML = "";
      $(".preview").appendChild(originalImage.cloneNode());
      $(".crop-actions").hidden = true;
      $("#recrop").hidden = false; // Show the re-crop button
    };
  });

  $("#cancel-crop").addEventListener("click", () => {
    if (!cropper) return;

    // Use the initial preview image as the original image
    originalImage = new Image();
    originalImage.src = preivewImage.src;

    originalImage.onload = () => {
      // Set the blobURL from the original, un-cropped image
      fetch(originalImage.src)
        .then((res) => res.blob())
        .then((blob) => {
          blobURL = URL.createObjectURL(blob);
        });

      // Update dimensions and reset UI
      setNaturalDimension();
      resizeAndCompress(true);
      cropper.destroy();
      $(".crop-actions").hidden = true;
      $("#recrop").hidden = false; // Show the re-crop button
    };
  });

  let resizeAndCompress = (compressing) => {
    let canvas = document.createElement("canvas"),
      quality = +$("#compressor").value,
      mimeType = $("#download-format").value || "image/jpeg",
      ctx = canvas.getContext("2d");

    // Setting canvas height and width according to input values
    canvas.height = $("#height").value;
    canvas.width = $("#width").value;

    // If there's no originalImage (e.g., before cropping), exit.
    if (!originalImage) return;

    // Drawing the currently selected iamge onto the canvas
    ctx.drawImage(originalImage, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        // Setting the compressed size when compressing
        if (!isNa || compressing)
          $(".compressed-size").textContent = sizeFormat(blob.size);
        $(".cur-size").textContent = sizeFormat(blob.size); // Setting current size

        // Override blobURL and Converting blob to and image preview src
        blobURL = URL.createObjectURL(blob);

        if (compressing) {
          // Set the Quality level to showing in precentage
          $(".quality-level").textContent = (quality / 1) * 100 + "%";
          // Update the preview image src only if it's not being used by cropper
          if (!$(".preview").contains(preivewImage)) {
            $(".preview").querySelector("img").src = blobURL;
            isNa = false;
          }
        }
      },
      mimeType,
      quality,
    );
  };

  $("#compressor").addEventListener("input", () => {
    // Pass `true` to indicate it's a compression action
    resizeAndCompress(true);
  });
  $("#reset").addEventListener(
    "click",
    () => (setNaturalDimension(), resizeAndCompress(true)),
  );

  let updateResizeDimension = () => {
    $(".resized-dimension").textContent =
      `${$("#width").value} x ${$("#height").value}`;
    // If a target size was previously set, re-apply it with the new dimensions
    if (lastTargetSizeBytes) {
      compressToTargetSize(lastTargetSizeBytes);
    } else {
      resizeAndCompress();
    }
  };

  $("#width").addEventListener("input", () => {
    // Maintaining aspect ratio of image height, if ratio is checked
    if ($("#ratio").checked)
      $("#height").value = Math.floor($("#width").value / ogRatio);
    updateResizeDimension();
  });

  $("#height").addEventListener("input", () => {
    // Maintaining aspect ratio of image width, if ratio is checked
    if ($("#ratio").checked)
      $("#width").value = Math.floor($("#height").value * ogRatio);
    updateResizeDimension();
  });

  $("#lossless-checkbox").addEventListener("change", (e) => {
    const isLossless = e.target.checked;
    const qualitySlider = $("#compressor");
    const downloadFormat = $("#download-format");

    if (isLossless) {
      // Disable quality slider and set to max
      qualitySlider.disabled = true;
      $(".quality-level").textContent = "Lossless (PNG)";
      // Force format to PNG
      downloadFormat.value = "image/png";
    } else {
      // Re-enable quality slider
      qualitySlider.disabled = false;
      $(".quality-level").textContent =
        Math.round(qualitySlider.value * 100) + "%";
    }
    resizeAndCompress(true); // Re-process the image with the new setting
  });

  $("#enhance-4k").addEventListener("click", () => {
    if (!originalImage) {
      alert("Please upload an image first.");
      return;
    }

    const K4_RESOLUTION = 3840;

    // Check if the image is landscape or portrait to set the longest side to 4K
    if (ogRatio >= 1) {
      // Landscape or square
      $("#width").value = K4_RESOLUTION;
      $("#height").value = Math.floor(K4_RESOLUTION / ogRatio);
    } else {
      // Portrait
      $("#height").value = K4_RESOLUTION;
      $("#width").value = Math.floor(K4_RESOLUTION * ogRatio);
    }
    updateResizeDimension();
  });

  $("#recrop").addEventListener("click", () => {
    if (!originalImage) {
      alert("No image to re-crop.");
      return;
    }

    // Use the current originalImage to re-initialize the cropper
    const recropImage = originalImage.cloneNode();
    $(".preview").innerHTML = "";
    $(".preview").appendChild(recropImage);

    // Show crop actions and hide the re-crop button
    $(".crop-actions").hidden = false;
    $("#recrop").hidden = true;

    // Initialize a new cropper instance
    cropper = new Cropper(recropImage, {
      aspectRatio: NaN, // Free aspect ratio
      viewMode: 1,
    });
  });

  $("#passport-size").addEventListener("click", () => {
    if (!originalImage) {
      alert("Please upload an image first.");
      return;
    }

    const PASSPORT_DIMENSION = 600; // Common digital requirement (e.g., 600x600 px)

    // Unlock aspect ratio to enforce passport dimensions
    // This may distort the image, which is expected for resizing to a fixed-ratio format.
    $("#ratio").checked = false;

    // Set the width and height to a standard passport photo size
    $("#width").value = PASSPORT_DIMENSION;
    $("#height").value = PASSPORT_DIMENSION;

    updateResizeDimension();
  });

  // Function to generate a blob for a given quality
  const getBlobForQuality = (quality) => {
    return new Promise((resolve) => {
      const canvas = document.createElement("canvas");
      canvas.width = $("#width").value;
      canvas.height = $("#height").value;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(originalImage, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        "image/jpeg",
        quality,
      );
    });
  };

  // Reusable function to compress to a specific target size in bytes
  const compressToTargetSize = async (targetSizeBytes) => {
    if (!originalImage) return;

    // Binary search to find the optimal quality
    let minQuality = 0;
    let maxQuality = 1;
    let bestQuality = 0.5;
    let finalBlob;

    // Add a loading indicator
    $("#compress-to-size").textContent = "Applying...";
    $("#compress-to-size").disabled = true;

    for (let i = 0; i < 10; i++) {
      // Limit iterations
      const midQuality = (minQuality + maxQuality) / 2;
      const blob = await getBlobForQuality(midQuality);

      if (blob.size > targetSizeBytes) {
        maxQuality = midQuality;
      } else {
        minQuality = midQuality;
        bestQuality = midQuality;
        finalBlob = blob;
      }
    }

    if (finalBlob) {
      // Use the blob that was found to be the correct size
      blobURL = URL.createObjectURL(finalBlob);
      preivewImage.src = blobURL;
      $(".compressed-size").textContent = sizeFormat(finalBlob.size);
      $(".cur-size").textContent = sizeFormat(finalBlob.size);
      $(".quality-level").textContent = Math.round(bestQuality * 100) + "%";
      $("#compressor").value = bestQuality;
      isNa = false;
    } else {
      alert(
        "Could not compress to the target size. Try a larger size or different dimensions.",
      );
    }

    $("#compress-to-size").textContent = "Apply Target Size";
    $("#compress-to-size").disabled = false;
  };

  // Event listener for the new "Apply Target Size" button
  $("#compress-to-size").addEventListener("click", async () => {
    if (!originalImage) {
      alert("Please upload an image first.");
      return;
    }

    const targetSizeInput = +$("#target-size-input").value;
    if (!targetSizeInput || targetSizeInput <= 0) {
      alert("Please enter a valid target size.");
      return;
    }

    const unit = $("#target-size-unit").value;
    lastTargetSizeBytes =
      unit === "mb" ? targetSizeInput * 1024 * 1024 : targetSizeInput * 1024;

    // Call the reusable compression function
    await compressToTargetSize(lastTargetSizeBytes);
  });

  $("#download").addEventListener("click", () => {
    const format = $("#download-format").value;
    const quality = +$("#compressor").value;
    const canvas = document.createElement("canvas");
    canvas.width = $("#width").value;
    canvas.height = $("#height").value;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(originalImage, 0, 0, canvas.width, canvas.height);

    if (format === "application/pdf") {
      const imgData = canvas.toDataURL("image/jpeg", quality);
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? "landscape" : "portrait",
        unit: "px",
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(imgData, "JPEG", 0, 0, canvas.width, canvas.height);
      pdf.save(`${Date.now()}.pdf`);
      return;
    }

    let link = document.createElement("a");
    // Passing canvas blob url as href value of <a> element
    link.href = blobURL;
    const extension = format.split("/")[1];
    link.download = `${Date.now()}.${extension}`; // Passing current date as download value
    link.click(); // Clicking <a> element so the image download
  });
})();

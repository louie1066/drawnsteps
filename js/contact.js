/* Contact form: builds a mailto link from the form fields and opens the visitor's email app.
   The site has no server, so nothing is sent from this page. */
(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var address = form.getAttribute("data-email");

  // A link such as contact.html?topic=report-a-problem&guide=Title (from the "Report a problem" line at the
  // bottom of each guide) selects that topic and starts the message with the guide's name.
  var params = new URLSearchParams(window.location.search);
  var topicSelect = form.elements["topic"];
  var messageBox = form.elements["message"];
  if (params.get("topic") === "report-a-problem" && topicSelect) {
    for (var i = 0; i < topicSelect.options.length; i++) {
      if (topicSelect.options[i].text === "Report a problem") topicSelect.selectedIndex = i;
    }
  }
  var guideTitle = (params.get("guide") || "").slice(0, 200);
  if (guideTitle && messageBox && !messageBox.value) {
    // Set as plain text, never as HTML, so nothing in the link can run as code.
    messageBox.value = "Guide: " + guideTitle + "\n\nWhat is wrong or unclear: ";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    var data = new FormData(form);
    var subject = "[Drawnsteps] " + data.get("topic");
    var body =
      "Name: " + (data.get("name") || "not given") + "\n" +
      "Reply to: " + data.get("email") + "\n\n" +
      data.get("message");

    window.location.href =
      "mailto:" + address +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(body);
  });
})();

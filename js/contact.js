/* Contact form: builds a mailto link from the form fields and opens the visitor's email app.
   The site has no server, so nothing is sent from this page. */
(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var address = form.getAttribute("data-email");

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    var data = new FormData(form);
    var subject = "[Fixwise] " + data.get("topic");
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

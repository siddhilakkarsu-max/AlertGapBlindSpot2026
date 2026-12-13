# Email and text alerts

GitHub Pages serves the website. Sending notifications also needs a private server, a scheduled job and a sending account. Until those are connected, the signup shows that delivery is unavailable and collects no contact details.

## Connect a sender

- **Email.** Verify your sender or authenticate your domain in SendGrid. Create a restricted key with Mail Send access. Set `SENDGRID_API_KEY` and `ALERTGAP_FROM_EMAIL` on your server. [Sender setup](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/sender-identity) · [Mail Send API](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send)
- **Text.** Create a Twilio Messaging Service, add a sender approved for your recipients and configure STOP handling. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_MESSAGING_SERVICE_SID` on your server. [Messaging Services](https://www.twilio.com/docs/messaging/services) · [Sending a message](https://www.twilio.com/docs/messaging/api/message-resource) · [Opt-out settings](https://www.twilio.com/docs/messaging/tutorials/advanced-opt-out)

You can launch either channel first. Each subscription covers one county, one address or number and one alert language.

## Host the API

Use a host that supports Python 3.10 or later, HTTPS, scheduled tasks and a persistent private disk. Check out this project. Give the web process and scheduled job the same environment and database. Store credentials in the host's secret settings. Only the public API address goes in the website.

| Server setting | Value |
| --- | --- |
| `ALERTGAP_DB` | Absolute path on a private disk, e.g. `/var/lib/alertgap/subscribers.sqlite3`. Create the parent directory outside the checkout and limit file access to the service account. |
| `ALERTGAP_SECRET` | Stable random secret. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Rotating it invalidates pending codes and unsubscribe links. |
| `ALERTGAP_SITE_URL` | Public site root, including its GitHub Pages repository path. Its origin is allowed to call the API. |
| `ALERTGAP_API_URL` | Public HTTPS service root, e.g. `https://alerts-api.example.org`. |
| `NWS_USER_AGENT` | Application name and a monitored contact address. [NWS API guidance](https://www.weather.gov/documentation/services-web-api) |
| `ALERTGAP_DAILY_CODES` | Optional sitewide verification-message cap. Defaults to 300 in a 24-hour window. |

From the checkout, run these commands in the server's Python environment. Configure the host to keep the second command running and route the public API URL to it over HTTPS. At the reverse proxy, trust only the proxy's client-address header, and keep request bodies and unsubscribe query strings out of access logs. [Waitress server options](https://docs.pylonsproject.org/projects/waitress/en/stable/runner.html)

```sh
python -m pip install waitress
waitress-serve --listen=127.0.0.1:8787 notifications.service:application
```

## Start the alert checks

Run `python -m notifications.poll` once from the checkout, then schedule it every minute on the same host. For cron, replace the paths below with your checkout and Python environment. Load the private environment settings in the scheduler as well.

```cron
* * * * * cd /srv/alertgap && /srv/alertgap-venv/bin/python -m notifications.poll
```

Open `/status` on the API. A channel becomes available when its sender settings exist and a complete NWS poll succeeded within the past ten minutes. Providers can still reject a message. Monitor NWS poll failures and provider delivery logs. The private database records accepted, rejected and uncertain handoffs. A timeout is held for inspection to avoid sending the same alert twice.

## Connect the website

Set the public API URL in `alerts.html` and redeploy.

```html
<meta name="alertgap-notification-api" content="https://alerts-api.example.org">
```

1. Choose a county and language. Open **Get alerts by email or text**.
2. For an actual delivery test, enter your own address or number. Request a code and enter it within ten minutes.
3. To unsubscribe, use **Stop these alerts** after signup or the stop link in a message. Confirming deletes that county and contact subscription. Removing a county from your browser only changes the local list.

The worker checks official active NWS alerts with SAME codes for the county. It uses agency translations when present and labels original wording when it falls back. Texts give the event name and county with a link for instructions. Emails can include the agency's full wording. Contacts stay out of browser storage. The private database retains verified contacts until they unsubscribe.

## Test without sending messages

Run `python -m unittest discover -s tests -p test_notifications.py`. The tests use temporary storage, fictional recipients and simulated senders and weather data. To inspect the API locally, run `python -m notifications.service` on port 8787 and set the exact local site address in `ALERTGAP_SITE_URL`. Without sender settings and a recent poll, both channels stay unavailable.

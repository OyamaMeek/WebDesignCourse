from html.parser import HTMLParser
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1] / "assignments/261214"


class FormPage(HTMLParser):
    def __init__(self, filename):
        super().__init__()
        self.tags = {}
        self.feed((ROOT / filename).read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        self.tags.setdefault(tag, []).append(dict(attrs))


class LoginRegisterTest(unittest.TestCase):
    def test_login_controls(self):
        tags = FormPage("index.html").tags
        self.assertEqual(tags["button"][0].get("type"), "button")
        remember = next(i for i in tags["input"] if i["type"] == "checkbox")
        self.assertIn(remember["id"], [label.get("for") for label in tags["label"]])

    def test_registration_fields(self):
        tags = FormPage("register.html").tags
        inputs = tags["input"]
        self.assertEqual({i["name"]: i["type"] for i in inputs if "name" in i}, {
            "username": "text", "password": "password", "email": "email",
            "name": "text", "phone": "tel", "gender": "radio",
            "birthday": "date", "captcha": "text",
        })
        genders = [i for i in inputs if i.get("name") == "gender"]
        self.assertEqual(len(genders), 2)
        self.assertEqual(sum("checked" in i for i in genders), 1)
        self.assertEqual((ROOT / tags["img"][0]["src"]).resolve(), ROOT / "img/ma.jpg")
        self.assertTrue((ROOT / "img/ma.jpg").is_file())

    def test_navigation(self):
        for page, target in [("index.html", "register.html"), ("register.html", "index.html")]:
            links = FormPage(page).tags.get("a", [])
            self.assertIn(ROOT / target, [(ROOT / a["href"]).resolve() for a in links])

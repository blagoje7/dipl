"""
Project management through the API: create, list, open, save, delete,
export and import -- and what the basic edition refuses.
"""

from fastapi.testclient import TestClient

ROUTER = {
    "id": "r1",
    "hostname": "R1",
    "role": "router",
    "vendor": "cisco_ios",
    "interfaces": [
        {"name": "GigabitEthernet0/0", "port_type": "ge", "ip_address": "10.0.0.1/30"},
        {"name": "GigabitEthernet0/1", "port_type": "ge"},
    ],
    "loopbacks": [{"id": 0, "ip_address": "10.255.0.1/32"}],
    "default_route": "10.0.0.2",
    "static_routes": [{"prefix": "172.16.0.0/16", "next_hop": "10.0.0.2"}],
    "x": 120,
    "y": 80,
}
SWITCH = {
    "id": "s1",
    "hostname": "SW1",
    "role": "switch",
    "vendor": "cisco_ios",
    "interfaces": [{"name": "GigabitEthernet0/1", "port_type": "ge"}],
}
CABLE = {
    "id": "l1",
    "device_a": "r1",
    "interface_a": "GigabitEthernet0/1",
    "device_b": "s1",
    "interface_b": "GigabitEthernet0/1",
    "medium": "straight_through",
}


def _create(client: TestClient, name: str = "Office") -> dict:
    response = client.post("/api/topology/projects", json={"name": name})
    assert response.status_code == 201
    return response.json()


def _filled(client: TestClient) -> dict:
    project = _create(client)
    project["devices"] = [ROUTER, SWITCH]
    project["links"] = [CABLE]
    project["annotations"] = [{"id": "z1", "kind": "shape", "label": "Server room"}]
    response = client.put(f"/api/topology/projects/{project['id']}", json=project)
    assert response.status_code == 200, response.text
    return client.get(f"/api/topology/projects/{project['id']}").json()


def test_a_new_project_starts_empty(client):
    project = _create(client)
    body = client.get(f"/api/topology/projects/{project['id']}").json()
    assert body["name"] == "Office"
    assert body["devices"] == [] and body["links"] == [] and body["annotations"] == []


def test_the_list_counts_devices(client):
    _filled(client)
    _create(client, "Empty")
    summaries = {s["name"]: s for s in client.get("/api/topology/projects").json()}
    assert summaries["Office"]["device_count"] == 2
    assert summaries["Empty"]["device_count"] == 0


def test_a_saved_project_comes_back_as_it_was_saved(client):
    body = _filled(client)
    router = body["devices"][0]
    assert router["interfaces"][0]["ip_address"] == "10.0.0.1/30"
    assert router["loopbacks"][0]["ip_address"] == "10.255.0.1/32"
    assert router["static_routes"] == [{"prefix": "172.16.0.0/16", "next_hop": "10.0.0.2"}]
    assert (router["x"], router["y"]) == (120, 80)
    assert body["links"][0]["medium"] == "straight_through"
    assert body["annotations"][0]["label"] == "Server room"


def test_a_setting_this_edition_does_not_have_is_refused_not_dropped(client):
    """
    Pydantic drops unknown fields unless told otherwise. A save that
    carried a VLAN or an OSPF block would then come back without it and
    nothing would say so.
    """
    project = _create(client)
    project["vlans"] = [{"id": 10, "name": "USERS"}]
    assert client.put(f"/api/topology/projects/{project['id']}", json=project).status_code == 422

    project = _create(client)
    project["devices"] = [{**ROUTER, "ospf": {"enabled": True}}]
    assert client.put(f"/api/topology/projects/{project['id']}", json=project).status_code == 422


def test_save_refuses_a_body_for_another_project(client):
    project = _create(client)
    other = _create(client, "Other")
    response = client.put(f"/api/topology/projects/{other['id']}", json=project)
    assert response.status_code == 400


def test_deleting_a_project_removes_it(client):
    project = _create(client)
    assert client.delete(f"/api/topology/projects/{project['id']}").status_code == 200
    assert client.get(f"/api/topology/projects/{project['id']}").status_code == 404
    assert client.get("/api/topology/projects").json() == []


def test_an_unknown_project_is_a_404_that_names_it(client):
    response = client.get("/api/topology/projects/nope")
    assert response.status_code == 404
    assert "nope" in response.json()["detail"]


def test_export_and_import_make_a_copy_with_a_new_id(client):
    original = _filled(client)
    document = client.get(f"/api/topology/projects/{original['id']}/export").json()
    assert document["schema"] == "netengineer.project/1"

    response = client.post("/api/topology/projects/import", json=document)
    assert response.status_code == 201
    copy = response.json()
    assert copy["id"] != original["id"]
    assert {**copy, "id": original["id"]} == original
    assert len(client.get("/api/topology/projects").json()) == 2


def test_a_project_from_the_full_edition_is_refused_by_name(client):
    """Importing it without its VLANs would hand back a different network."""
    document = {
        "schema": "netengineer.project/1",
        "project": {
            "id": "x",
            "name": "Campus",
            "vlans": [{"id": 10, "name": "USERS"}],
            "devices": [
                {**ROUTER, "ospf": {"enabled": True}, "mgmt_ip": None},
                {**SWITCH, "id": "s2", "mgmt_ip": None},
            ],
        },
    }
    response = client.post("/api/topology/projects/import", json=document)
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert "basic edition" in detail
    # One mention per kind of setting, not one per device that has it
    for named in ("vlans", "devices[].ospf", "devices[].mgmt_ip"):
        assert named in detail
    assert detail.count("devices[].mgmt_ip") == 1
    assert client.get("/api/topology/projects").json() == []


def test_a_document_that_is_not_an_export_is_refused(client):
    assert client.post("/api/topology/projects/import", json={"project": {}}).status_code == 400
    response = client.post("/api/topology/projects/import",
                           json={"schema": "netengineer.project/1"})
    assert response.status_code == 400


def test_validation_runs_on_the_stored_project(client):
    body = _filled(client)
    findings = client.post(f"/api/validation/{body['id']}").json()
    # The router and the switch are joined by a straight cable on copper:
    # nothing about that cable is wrong.
    assert [f for f in findings if f["link_id"] == "l1"] == []


def test_port_naming_covers_every_dialect(client):
    tables = {t["vendor"]: t for t in client.get("/api/hardware/naming").json()}
    assert set(tables) == {"cisco_ios", "huawei_vrp", "juniper_junos"}
    assert tables["juniper_junos"]["templates"]["ge"] == "ge-0/0/{n}"
    assert tables["cisco_ios"]["templates"]["sfp_plus"] == "TenGigabitEthernet0/{n}"

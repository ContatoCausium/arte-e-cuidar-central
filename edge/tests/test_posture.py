from aec_edge.posture import Pose, Tracker, posture

UP = Pose((0.5, 0.3), (0.5, 0.6), 0.9)
LYING = Pose((0.3, 0.8), (0.6, 0.82), 0.9)


def test_posture():
    assert posture(UP) == "upright"
    assert posture(LYING) == "lying"
    assert posture(Pose((0.3, 0.8), (0.6, 0.82), 0.2)) == "unknown"


def test_fast_transition_is_possible_fall():
    t = Tracker()
    assert t.update(UP, 0.0) is None
    assert t.update(LYING, 1.0) == "fall"


def test_lying_out_of_bed_becomes_on_floor_once():
    t = Tracker()
    assert t.update(LYING, 0.0) is None
    assert t.update(LYING, 6.0) == "person_on_floor"
    assert t.update(LYING, 7.0) is None  # cooldown


def test_lying_on_bed_is_ignored():
    t = Tracker(bed_zones=[[0.2, 0.7, 0.6, 0.25]])
    t.update(UP, 0.0)
    assert t.update(LYING, 1.0) is None
    assert t.update(LYING, 10.0) is None


BED = [[0.3, 0.5, 0.4, 0.2]]
EDGE = Pose((0.6, 0.45), (0.6, 0.62), 0.9, (0.6, 0.78))        # quadril na cama, joelhos para fora
IN_BED = Pose((0.5, 0.45), (0.5, 0.62), 0.9, (0.6, 0.62))      # sentada com as pernas na cama


def test_bed_edge_is_off_by_default():
    t = Tracker(bed_zones=BED)
    assert t.update(EDGE, 0.0) is None
    assert t.update(EDGE, 10.0) is None


def test_bed_edge_fires_after_hold_and_once():
    t = Tracker(bed_zones=BED, bed_edge=True)
    assert t.update(EDGE, 0.0) is None
    assert t.update(EDGE, 2.0) is None
    assert t.update(EDGE, 3.0) == "bed_edge"
    assert t.update(EDGE, 5.0) is None  # cooldown


def test_sitting_with_legs_on_bed_or_hidden_knees_is_ignored():
    t = Tracker(bed_zones=BED, bed_edge=True)
    for now in (0.0, 5.0, 10.0):
        assert t.update(IN_BED, now) is None
        assert t.update(Pose(EDGE.shoulder_mid, EDGE.hip_mid, 0.9), now + 1) is None


def test_leaving_the_edge_restarts_the_count():
    t = Tracker(bed_zones=BED, bed_edge=True)
    t.update(EDGE, 0.0)
    t.update(IN_BED, 2.0)
    assert t.update(EDGE, 4.0) is None

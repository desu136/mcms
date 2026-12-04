import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mcms_mobile/core/api/api_client.dart';
import 'package:mcms_mobile/features/doctor/data/doctor_models.dart';
import 'package:mcms_mobile/features/lab/data/lab_models.dart';
import 'package:mcms_mobile/features/lab/data/lab_repository.dart';
import 'package:mcms_mobile/features/lab/presentation/widgets/lab_order_card.dart';

class FakeLabApiClient extends MobileApiClient {
  String currentStatus = 'PENDING';
  bool hasResult = false;
  bool isVerified = false;
  String resultValue = '11.2';

  Map<String, dynamic> _buildOrderDto() => {
        'id': 'ord-1',
        'orderNumber': 'LAB-1001',
        'patientId': 'pat-1',
        'patientName': 'Aster Mulu',
        'patientPid': 'PID-001',
        'patientGender': 'FEMALE',
        'patientDateOfBirth': '1996-05-12T00:00:00.000Z',
        'patientBloodType': 'O+',
        'patientAllergies': 'Penicillin',
        'priority': 'STAT',
        'status': currentStatus,
        'clinicalNotes': 'Rule out anemia',
        'orderedAt': '2026-12-03T08:00:00.000Z',
        'orderingDoctorId': 'doc-1',
        'orderingDoctorName': 'Dr. Fitsum Alemu',
        'requestedTests': [
          {
            'testName': 'Complete Blood Count (CBC)',
            'testCategory': 'Hematology',
            'sampleType': 'Blood',
          }
        ],
        'samples': [
          {
            'id': 'smp-1',
            'sampleId': 'SMP-1001',
            'sampleType': 'Blood',
            'tubeType': 'EDTA Purple Top',
            'status': currentStatus == 'PENDING'
                ? 'PENDING'
                : currentStatus == 'COLLECTED'
                    ? 'COLLECTED'
                    : 'IN_LAB',
            'collectedAt': currentStatus == 'PENDING'
                ? null
                : '2026-12-03T08:15:00.000Z',
            'receivedAt':
                (currentStatus == 'IN_LAB' || currentStatus == 'RESULTED' || currentStatus == 'VERIFIED')
                    ? '2026-12-03T08:30:00.000Z'
                    : null,
          }
        ],
        'results': hasResult
            ? [
                {
                  'id': 'res-1',
                  'testName': 'Hemoglobin',
                  'testCategory': 'Hematology',
                  'value': resultValue,
                  'unit': 'g/dL',
                  'referenceRange': '12.0 - 16.0',
                  'isAbnormal': true,
                  'notes': 'Low Hb confirmed',
                  'performedByName': 'Getachew Tadesse',
                  'performedAt': '2026-12-03T09:00:00.000Z',
                  'verifiedByName': isVerified ? 'Getachew Tadesse' : null,
                  'verifiedAt': isVerified ? '2026-12-03T09:10:00.000Z' : null,
                }
              ]
            : <Map<String, dynamic>>[],
      };

  @override
  Future<List<dynamic>> getLabOrders({String? patientId, String? status}) async {
    return [_buildOrderDto()];
  }

  @override
  Future<Map<String, dynamic>> getPatients(
      {String? search, int? page, int? limit}) async {
    return {
      'data': [
        {
          'id': 'pat-1',
          'pid': 'PID-001',
          'fullName': 'Aster Mulu',
          'gender': 'FEMALE',
          'bloodType': 'O+',
          'allergies': 'Penicillin',
          'status': 'ACTIVE',
        }
      ],
      'total': 1,
    };
  }

  @override
  Future<Map<String, dynamic>> collectLabSample(
      String orderId, String sampleId, Map<String, dynamic> data) async {
    currentStatus = 'COLLECTED';
    return _buildOrderDto();
  }

  @override
  Future<Map<String, dynamic>> receiveLabSample(String orderId, String sampleId,
      [Map<String, dynamic>? data]) async {
    currentStatus = 'IN_LAB';
    return _buildOrderDto();
  }

  @override
  Future<Map<String, dynamic>> recordLabResult(
      String orderId, Map<String, dynamic> data) async {
    hasResult = true;
    resultValue = data['value'] as String? ?? '11.2';
    currentStatus = 'RESULTED';
    return _buildOrderDto();
  }

  @override
  Future<Map<String, dynamic>> updateLabResult(
      String orderId, String resultId, Map<String, dynamic> data) async {
    resultValue = data['value'] as String? ?? resultValue;
    return _buildOrderDto();
  }

  @override
  Future<Map<String, dynamic>> verifyAllLabResults(String orderId) async {
    isVerified = true;
    currentStatus = 'VERIFIED';
    return _buildOrderDto();
  }
}

void main() {
  test('Full Lab Tech Mobile state progression & Doctor Mobile DTO consistency',
      () async {
    final fakeApi = FakeLabApiClient();
    final notifier = LabNotifier(fakeApi);

    await notifier.loadFromApi();
    expect(notifier.state.orders.length, 1);
    expect(notifier.state.orders.first.status, LabOrderStatus.pending);
    expect(notifier.state.kpis.pendingDraw, 1);

    await notifier.collectSample('ord-1', 'smp-1',
        sampleType: 'Blood', sampleBarcode: 'SMP-1001');
    expect(notifier.state.orders.first.status, LabOrderStatus.collected);

    await notifier.receiveSample('ord-1', 'smp-1', notes: 'Intact');
    expect(notifier.state.orders.first.status, LabOrderStatus.inLab);

    await notifier.recordResult('ord-1',
        testName: 'Hemoglobin',
        testCategory: 'Hematology',
        value: '11.2',
        unit: 'g/dL',
        referenceRange: '12.0 - 16.0',
        isAbnormal: true);
    expect(notifier.state.orders.first.status, LabOrderStatus.resulted);
    expect(notifier.state.abnormalAlerts.length, 1);

    await notifier.updateResult('ord-1', 'res-1',
        testName: 'Hemoglobin',
        value: '11.4',
        isAbnormal: true);
    expect(notifier.state.orders.first.results.first.value, '11.4');

    final verifiedOrder = await notifier.verifyAllResults('ord-1');
    expect(verifiedOrder.status, LabOrderStatus.verified);
    expect(verifiedOrder.results.first.isVerified, isTrue);

    // Doctor Mobile DTO parsing verifies released results cleanly
    final docView = LabResultItem.fromDto((await fakeApi.getLabOrders()).first
        as Map<String, dynamic>);
    expect(docView.testName, 'Hemoglobin');
    expect(docView.result, 'Hemoglobin: 11.4 g/dL');
    expect(docView.status, 'Abnormal');
  });

  testWidgets('LabOrderCard renders live order without overflow',
      (WidgetTester tester) async {
    final order = LabTestOrder.fromDto(FakeLabApiClient()._buildOrderDto());

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: Scaffold(
            body: LabOrderCard(order: order, onAction: () {}),
          ),
        ),
      ),
    );

    expect(find.text('Aster Mulu'), findsOneWidget);
    expect(find.text('Complete Blood Count (CBC)'), findsOneWidget);
    expect(find.text('Collect Sample'), findsOneWidget);
  });
}


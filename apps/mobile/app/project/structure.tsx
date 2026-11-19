import { MaterialIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../src/components/text';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ListRow,
  LoadingState,
  Screen,
  SectionTitle,
} from '../../src/components/ui';
import { useI18n } from '../../src/i18n';
import { useEntityRecords } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

interface StructureRecord {
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numberText(value: unknown): string | null {
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return null;
}

function sortStructure(records: readonly StructureRecord[]): readonly StructureRecord[] {
  return [...records]
    .filter((record) => record.data.deletedAt === null || record.data.deletedAt === undefined)
    .sort((left, right) => {
      const leftOrder = numberText(left.data.sortOrder);
      const rightOrder = numberText(right.data.sortOrder);
      if (leftOrder !== null && rightOrder !== null && leftOrder !== rightOrder) {
        return Number(leftOrder) - Number(rightOrder);
      }
      return text(left.data.name).localeCompare(text(right.data.name));
    });
}

export default function StructureRoute() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { fieldContext, setFieldContext } = useWorkspace();
  const buildings = useEntityRecords('building');
  const floors = useEntityRecords('floor');
  const zones = useEntityRecords('zone');
  const rooms = useEntityRecords('room');
  const lots = useEntityRecords('lot');

  const [buildingId, setBuildingId] = useState<string | null>(fieldContext.buildingId);
  const [floorId, setFloorId] = useState<string | null>(fieldContext.floorId);
  const [zoneId, setZoneId] = useState<string | null>(fieldContext.zoneId);
  const [roomId, setRoomId] = useState<string | null>(fieldContext.roomId);
  const [lotId, setLotId] = useState<string | null>(fieldContext.lotId);
  const [saved, setSaved] = useState(false);

  const buildingList = useMemo(() => sortStructure(buildings.records), [buildings.records]);
  const floorList = useMemo(
    () =>
      sortStructure(
        floors.records.filter(
          (record) => buildingId === null || record.data.buildingId === buildingId,
        ),
      ),
    [buildingId, floors.records],
  );
  const zoneList = useMemo(
    () =>
      sortStructure(
        zones.records.filter((record) => floorId === null || record.data.floorId === floorId),
      ),
    [floorId, zones.records],
  );
  const roomList = useMemo(
    () =>
      sortStructure(
        rooms.records.filter(
          (record) =>
            (floorId === null || record.data.floorId === floorId) &&
            (zoneId === null || record.data.zoneId === zoneId),
        ),
      ),
    [floorId, rooms.records, zoneId],
  );
  const lotList = useMemo(() => sortStructure(lots.records), [lots.records]);

  const selectedBuilding = buildingList.find((record) => record.id === buildingId) ?? null;
  const selectedFloor = floorList.find((record) => record.id === floorId) ?? null;
  const selectedZone = zoneList.find((record) => record.id === zoneId) ?? null;
  const selectedRoom = roomList.find((record) => record.id === roomId) ?? null;
  const selectedLot = lotList.find((record) => record.id === lotId) ?? null;

  const loading =
    buildings.loading || floors.loading || zones.loading || rooms.loading || lots.loading;

  const apply = async () => {
    await setFieldContext({
      buildingId: selectedBuilding?.id ?? null,
      buildingName: selectedBuilding ? text(selectedBuilding.data.name) : null,
      floorId: selectedFloor?.id ?? null,
      floorName: selectedFloor ? text(selectedFloor.data.name) : null,
      zoneId: selectedZone?.id ?? null,
      zoneName: selectedZone ? text(selectedZone.data.name) : null,
      roomId: selectedRoom?.id ?? null,
      roomName: selectedRoom ? text(selectedRoom.data.name) : null,
      lotId: selectedLot?.id ?? null,
      lotName: selectedLot ? text(selectedLot.data.name) : null,
    });
    setSaved(true);
  };

  const clear = async () => {
    setBuildingId(null);
    setFloorId(null);
    setZoneId(null);
    setRoomId(null);
    setLotId(null);
    await setFieldContext({
      buildingId: null,
      buildingName: null,
      floorId: null,
      floorName: null,
      zoneId: null,
      zoneName: null,
      roomId: null,
      roomName: null,
      lotId: null,
      lotName: null,
    });
    setSaved(false);
  };

  const contextParts = [
    selectedBuilding ? text(selectedBuilding.data.name) : null,
    selectedFloor ? text(selectedFloor.data.name) : null,
    selectedZone ? text(selectedZone.data.name) : null,
    selectedRoom ? text(selectedRoom.data.name) : null,
    selectedLot ? text(selectedLot.data.name) : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <Screen>
      <AppHeader title={t('structure.title')} subtitle={t('structure.subtitle')} back />

      <Card style={{ marginBottom: 14 }}>
        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>
          {t('structure.contextHint')}
        </Text>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 4 }}>
          {contextParts.length > 0 ? contextParts.join(' · ') : t('home.noFieldContext')}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button label={t('structure.setContext')} size="sm" onPress={() => void apply()} />
          <Button
            label={t('structure.clear')}
            size="sm"
            variant="secondary"
            onPress={() => void clear()}
          />
          {saved ? <Badge label={t('structure.contextSet')} tone="success" /> : null}
        </View>
      </Card>

      {loading ? (
        <LoadingState />
      ) : buildingList.length === 0 ? (
        <EmptyState
          icon="apartment"
          title={t('structure.noBuildings')}
          body={t('structure.contextHint')}
        />
      ) : (
        <>
          <SectionTitle
            title={t('structure.buildings')}
            action={<Badge label={String(buildingList.length)} />}
          />
          {buildingList.map((record) => (
            <ListRow
              key={record.id}
              icon="apartment"
              title={text(record.data.name) || text(record.data.code)}
              subtitle={[
                text(record.data.code),
                `${t('structure.floorCount')}: ${numberText(record.data.floorCount) ?? '0'}`,
              ]
                .filter((part) => part.length > 0)
                .join(' · ')}
              badge={
                record.id === buildingId ? (
                  <Badge label={t('structure.selected')} tone="primary" />
                ) : undefined
              }
              onPress={() => {
                setBuildingId(record.id);
                setFloorId(null);
                setZoneId(null);
                setRoomId(null);
                setSaved(false);
              }}
            />
          ))}

          <SectionTitle
            title={t('structure.floors')}
            action={<Badge label={String(floorList.length)} />}
          />
          {floorList.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 8 }}>
              {t('structure.noFloors')}
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {floorList.map((record) => (
                <Chip
                  key={record.id}
                  label={[
                    text(record.data.name) || text(record.data.code),
                    numberText(record.data.level) ? `N${numberText(record.data.level)}` : null,
                  ]
                    .filter((part): part is string => Boolean(part))
                    .join(' · ')}
                  selected={record.id === floorId}
                  onPress={() => {
                    setFloorId(record.id);
                    setZoneId(null);
                    setRoomId(null);
                    setSaved(false);
                  }}
                />
              ))}
            </ScrollView>
          )}

          <SectionTitle
            title={t('structure.zones')}
            action={<Badge label={String(zoneList.length)} />}
          />
          {zoneList.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 8 }}>
              {t('structure.noZones')}
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {zoneList.map((record) => (
                <Chip
                  key={record.id}
                  label={text(record.data.name) || text(record.data.code)}
                  selected={record.id === zoneId}
                  onPress={() => {
                    setZoneId(record.id === zoneId ? null : record.id);
                    setRoomId(null);
                    setSaved(false);
                  }}
                />
              ))}
            </ScrollView>
          )}

          <SectionTitle
            title={t('structure.rooms')}
            action={<Badge label={String(roomList.length)} />}
          />
          {roomList.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 8 }}>
              {t('structure.noRooms')}
            </Text>
          ) : (
            roomList.map((record) => (
              <ListRow
                key={record.id}
                icon="meeting-room"
                title={text(record.data.name) || text(record.data.code)}
                subtitle={[
                  text(record.data.code),
                  numberText(record.data.area) ? `${numberText(record.data.area)} m²` : null,
                  text(record.data.usage),
                ]
                  .filter((part): part is string => Boolean(part))
                  .join(' · ')}
                badge={
                  record.id === roomId ? (
                    <Badge label={t('structure.selected')} tone="primary" />
                  ) : undefined
                }
                onPress={() => {
                  setRoomId(record.id === roomId ? null : record.id);
                  setSaved(false);
                }}
              />
            ))
          )}

          <SectionTitle
            title={t('structure.lots')}
            action={<Badge label={String(lotList.length)} />}
          />
          {lotList.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 8 }}>
              {t('structure.noLots')}
            </Text>
          ) : (
            lotList.map((record) => (
              <ListRow
                key={record.id}
                icon="category"
                title={text(record.data.name) || text(record.data.code)}
                subtitle={[text(record.data.code), text(record.data.description)]
                  .filter((part) => part.length > 0)
                  .join(' · ')}
                badge={
                  record.id === lotId ? (
                    <Badge label={t('structure.selected')} tone="primary" />
                  ) : undefined
                }
                onPress={() => {
                  setLotId(record.id === lotId ? null : record.id);
                  setSaved(false);
                }}
              />
            ))
          )}
        </>
      )}

      <Card style={{ marginTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <MaterialIcons name="info-outline" size={18} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>
            {t('structure.contextHint')}
          </Text>
        </View>
      </Card>

      <View style={{ height: 24 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingBottom: 12, paddingHorizontal: 1 },
});

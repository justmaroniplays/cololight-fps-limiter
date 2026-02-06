import QtQuick.Layouts

Item {
    anchors.fill: parent

    Column{
        width: parent.width
        height: parent.height
        spacing: 10

        Pane {
            width: parent.width
            height: (contentHeight + padding * 2) + 30

            background: Rectangle {
                color: "#070d16"
                radius: 8
                border.color: "#18232e"
                border.width: 1.5
            }

            GridLayout {
                id: grid
                anchors.fill: parent
                columns: 3
                rowSpacing: 2
                columnSpacing: 2

                BusyIndicator {
                    id: scanningIndicator
                    Layout.row: 0
                    Layout.column: 0
                    Layout.columnSpan: 1
                    Layout.fillWidth: true

                    Material.accent: "#88FFFFFF"
                    running: true
                    implicitWidth: 40
                    implicitHeight: 40
                }

                Text{
                    id: scanningText
                    Layout.row: 0
                    Layout.column: 1
                    Layout.columnSpan: 2
                    Layout.fillWidth: true

                    verticalAlignment: Text.AlignVCenter
                    color: "#88FFFFFF"
                    text: "Searching network for devices. \nThis may take several minutes..."
                    font.pixelSize: 14
                    font.family: "Red Hat Display"
                }
            }
        }

        ScrollView {
            width: parent.width
            height: parent.height - y
            clip: true
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff

            Grid {
                id: deviceGrid
                width: parent.parent.width
                columns: Math.max(1, Math.floor(width / 362)) // 352 + 10 for spacing
                spacing: 10

                property int itemWidth: (width - (columns - 1) * spacing) / columns

                Repeater{
                    model: service.controllers

                    delegate: Pane {
                        id: root
                        width: deviceGrid.itemWidth
                        height: (contentHeight + padding * 2) + 30
                        padding: 12

                        background: Rectangle {
                            color: "#070d16"
                            radius: 8
                            border.color: "#18232e"
                            border.width: 3
                        }

                        property var device: model.modelData.obj

                        ColumnLayout{
                            width: parent.width
                            spacing: 4

                            Item{
                                Layout.fillWidth: true
                                height: 100

                                Image {
                                    id: deviceImage
                                    anchors.left: parent.left
                                    anchors.leftMargin: 10
                                    anchors.verticalCenter: parent.verticalCenter
                                    width: 120
                                    height: 120
                                    source: root.device.deviceImage
                                    antialiasing: false
                                    mipmap: false
                                }

                                Item {
                                    id: textContainer
                                    anchors.left: deviceImage.right
                                    anchors.leftMargin: 10
                                    anchors.right: parent.right
                                    anchors.rightMargin: 10
                                    anchors.top: parent.top
                                    height: 100

                                    Text{
                                        y: 0
                                        id: deviceName
                                        anchors.left: parent.left
                                        anchors.right: removeButton.left
                                        anchors.rightMargin: 10
                                        color: theme.primarytextcolor
                                        text: root.device.name
                                        font.pixelSize: 18
                                        font.family: theme.primaryfont
                                        font.weight: Font.Bold
                                        verticalAlignment: Text.AlignVCenter
                                        elide: Text.ElideRight
                                    }

                                    Text{
                                        y: 26
                                        anchors.left: parent.left
                                        anchors.right: removeButton.left
                                        anchors.rightMargin: 10
                                        font.pixelSize: 12
                                        font.family: "Montserrat Regular"
                                        verticalAlignment: Text.AlignVCenter
                                        color: theme.secondarytextcolor
                                        text: `ID: ${root.device.id}`
                                        elide: Text.ElideRight
                                    }

                                    Text{
                                        y: 42
                                        anchors.left: parent.left
                                        anchors.right: removeButton.left
                                        anchors.rightMargin: 10
                                        font.pixelSize: 12
                                        font.family: "Montserrat Regular"
                                        verticalAlignment: Text.AlignVCenter
                                        color: theme.secondarytextcolor
                                        text: `Model: ${root.device.modelname || root.device.model}`
                                        elide: Text.ElideRight
                                    }

                                    Text{
                                        y: 58
                                        anchors.left: parent.left
                                        anchors.right: removeButton.left
                                        anchors.rightMargin: 10
                                        font.pixelSize: 12
                                        font.family: "Montserrat Regular"
                                        verticalAlignment: Text.AlignVCenter
                                        color: theme.secondarytextcolor
                                        text: "IP Address: " + (root.device.ip || "Unknown")
                                        elide: Text.ElideRight
                                    }

                                    SIconButton{
                                        id: removeButton
                                        anchors.right: parent.right
                                        anchors.top: parent.top
                                        width: 24
                                        height: 24
                                        iconSize: height

                                        icon.source: "qrc:/icons/Resources/Icons/Material/close_white_48dp.svg"

                                        onClicked: {
                                            discovery.remove(root.device)
                                        }
                                    }
                                }

                                SButton {
                                    id: deviceLink
                                    anchors.left: deviceImage.right
                                    anchors.leftMargin: 10
                                    anchors.top: textContainer.bottom

                                    color: (root.device.paired === true) ? hovered ? Qt.darker("#394e61", 1.5) : "#394e61" : hovered ? Qt.darker("#5664b1", 1.5) : "#5664b1"

                                    label.font.pixelSize: 16
                                    label.text: (root.device.paired === true) ? "Unlink" : "Link"
                                    label.font.family: "Red Hat Display"
                                    label.font.bold: true

                                    width: Math.min(210, textContainer.width + 10)
                                    height: 32

                                    onClicked: {
                                        if(root.device.paired === true){
                                            discovery.unlink(root.device);
                                        }else {
                                            discovery.link(root.device);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
